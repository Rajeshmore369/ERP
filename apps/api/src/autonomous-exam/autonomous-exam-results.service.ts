import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import crypto from 'crypto';
import { TenantDbService } from '../database/tenant-db.service.js';
import { AutonomousExamSettingsService } from './autonomous-exam-settings.service.js';
import { AutonomousExamOperationsService } from './autonomous-exam-operations.service.js';
import {
  AutonomousExamImportCsvDto,
  AutonomousExamPrintDto,
  AwardGraceMarksDto,
  BulkRevaluationActionDto,
  CalculateResultDto,
  CreateExamResultDto,
  CreateRevaluationRequestDto,
  CreateTranscriptRequestDto,
  DecideResultApprovalDto,
  DecideTranscriptRequestDto,
  IssueGradeCardsDto,
  PublicResultLookupDto,
  ReviewExamFormApplicationDto,
  SubmitExamFormApplicationDto,
  UpdateExamResultDto,
  UpdateRevaluationRequestDto,
  UpsertExamFormDto,
  UpsertGradeCardStructureDto,
  UpsertResultLedgerDto,
  VerifyRazorpayExamPaymentDto,
} from './dto/autonomous-exam.dto.js';
import {
  buildPdf14Buffer,
  computeCourseStatistics,
  computeWeightedGpa,
  evaluateRelativeGrade,
  formatDdMmYyyy,
  interpolateHtml,
  nextSeriesNumberInTx,
  normalizeDobToIso,
  paiseToRupees,
  parseCsvRows,
  toCsv,
  toPaise,
  writeAuditInTx,
} from './autonomous-exam-helpers.js';

@Injectable()
export class AutonomousExamResultsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly settingsService: AutonomousExamSettingsService,
    private readonly opsService: AutonomousExamOperationsService
  ) {}

  private assertResultNotLocked(status: string) {
    if (status === 'locked') {
      throw new HttpException(
        {
          title: 'Result Locked',
          code: 'RESULT_LOCKED',
          message: 'A locked result cannot be recalculated or modified',
        },
        HttpStatus.CONFLICT
      );
    }
  }

  // =========================================================================
  // 1. EXAM FORMS, APPLICATIONS & RAZORPAY PAYMENTS
  // =========================================================================

  async listExamForms(q: Record<string, any>) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const clauses = ['1=1'];
      if (q.exam_session_id) {
        params.push(Number(q.exam_session_id));
        clauses.push(`ef.exam_session_id = $${params.length}`);
      }
      if (q.is_active !== undefined && q.is_active !== '' && q.is_active !== 'all') {
        params.push(String(q.is_active) === 'true');
        clauses.push(`ef.is_active = $${params.length}`);
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        clauses.push(`ef.title ILIKE $${params.length}`);
      }

      const res = await query(
        `SELECT ef.id::text, ef.exam_session_id::text, es.title AS exam_session_title,
                ef.title, ef.semester_type, ef.includes, ef.form_definition_id::text,
                fd.schema AS form_schema,
                ef.fee_applicable, ef.fee_restriction, ef.attendance_restriction,
                ef.auto_select_subjects, ef.lock_subject_selection,
                ef.integration_account_id::text, ef.accepts_responses, ef.is_active, ef.created_at,
                (SELECT COUNT(*)::int FROM assessment a WHERE a.exam_session_id = ef.exam_session_id) AS assessment_count,
                (SELECT COUNT(*)::int FROM exam_form_application efa WHERE efa.exam_form_id = ef.id) AS applications_count,
                (SELECT COUNT(*)::int FROM exam_form_application efa WHERE efa.exam_form_id = ef.id AND efa.status = 'submitted') AS pending_applications_count
         FROM exam_form ef
         JOIN exam_session es ON es.id = ef.exam_session_id
         LEFT JOIN form_definition fd ON fd.id = ef.form_definition_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY ef.id DESC`,
        params
      );
      return {
        data: res.rows.map((r: any) => ({
          ...r,
          added_on_ddmmyyyy: formatDdMmYyyy(r.created_at),
        })),
        total: res.rows.length,
      };
    });
  }

  async upsertExamForm(id: string | null, dto: UpsertExamFormDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      let formDefId = dto.form_definition_id ? Number(dto.form_definition_id) : null;
      if (dto.form_schema && !formDefId) {
        const fdIns = await query(
          `INSERT INTO form_definition (purpose, category, title, audience, schema, status, is_active)
           VALUES ('generic', 'Autonomous Exam Form', $1, 'students', $2::jsonb, 'open', true)
           RETURNING id`,
          [dto.title.trim(), JSON.stringify(dto.form_schema)]
        );
        formDefId = Number(fdIns.rows[0].id);
      } else if (dto.form_schema && formDefId) {
        await query(`UPDATE form_definition SET schema = $1::jsonb WHERE id = $2`, [
          JSON.stringify(dto.form_schema),
          formDefId,
        ]);
      }

      if (id) {
        const upd = await query(
          `UPDATE exam_form
           SET exam_session_id = $1, title = $2, semester_type = $3, includes = $4::text[],
               form_definition_id = COALESCE($5, form_definition_id),
               fee_applicable = $6, fee_restriction = $7, attendance_restriction = $8,
               auto_select_subjects = $9, lock_subject_selection = $10,
               integration_account_id = $11, accepts_responses = $12, is_active = $13
           WHERE id = $14
           RETURNING id::text, exam_session_id::text, title, semester_type, includes, form_definition_id::text,
                     fee_applicable, fee_restriction, attendance_restriction, auto_select_subjects,
                     lock_subject_selection, accepts_responses, is_active`,
          [
            Number(dto.exam_session_id),
            dto.title.trim(),
            dto.semester_type || 'all',
            dto.includes || ['regular'],
            formDefId,
            dto.fee_applicable !== false,
            dto.fee_restriction === true,
            dto.attendance_restriction === true,
            dto.auto_select_subjects !== false,
            dto.lock_subject_selection === true,
            dto.integration_account_id ? Number(dto.integration_account_id) : null,
            dto.accepts_responses !== false,
            dto.is_active !== false,
            Number(id),
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException({ title: 'Not Found', code: 'EXAM_FORM_NOT_FOUND', message: 'Exam form not found' }, HttpStatus.NOT_FOUND);
        }
        await writeAuditInTx(query, user?.userId, 'autonomous_exam.exam_form', id, 'UPDATE', dto);
        return upd.rows[0];
      }

      const ins = await query(
        `INSERT INTO exam_form (
           exam_session_id, title, semester_type, includes, form_definition_id,
           fee_applicable, fee_restriction, attendance_restriction,
           auto_select_subjects, lock_subject_selection, integration_account_id,
           accepts_responses, is_active
         )
         VALUES ($1, $2, $3, $4::text[], $5, $6, $7, $8, $9, $10, $11, $12, $13)
         RETURNING id::text, exam_session_id::text, title, semester_type, includes, form_definition_id::text,
                   fee_applicable, fee_restriction, attendance_restriction, auto_select_subjects,
                   lock_subject_selection, accepts_responses, is_active`,
        [
          Number(dto.exam_session_id),
          dto.title.trim(),
          dto.semester_type || 'all',
          dto.includes || ['regular'],
          formDefId,
          dto.fee_applicable !== false,
          dto.fee_restriction === true,
          dto.attendance_restriction === true,
          dto.auto_select_subjects !== false,
          dto.lock_subject_selection === true,
          dto.integration_account_id ? Number(dto.integration_account_id) : null,
          dto.accepts_responses !== false,
          dto.is_active !== false,
        ]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.exam_form', ins.rows[0].id, 'CREATE', dto);
      return ins.rows[0];
    });
  }

  async copyExamForm(id: string, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const src = await query(`SELECT * FROM exam_form WHERE id = $1`, [Number(id)]);
      if (src.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'EXAM_FORM_NOT_FOUND', message: 'Exam form not found' }, HttpStatus.NOT_FOUND);
      }
      const f = src.rows[0];
      const ins = await query(
        `INSERT INTO exam_form (
           exam_session_id, title, semester_type, includes, form_definition_id,
           fee_applicable, fee_restriction, attendance_restriction,
           auto_select_subjects, lock_subject_selection, integration_account_id,
           accepts_responses, is_active
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         RETURNING id::text, title, exam_session_id::text, is_active`,
        [
          f.exam_session_id,
          `${f.title} (Copy)`,
          f.semester_type,
          f.includes,
          f.form_definition_id,
          f.fee_applicable,
          f.fee_restriction,
          f.attendance_restriction,
          f.auto_select_subjects,
          f.lock_subject_selection,
          f.integration_account_id,
          f.accepts_responses,
          f.is_active,
        ]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.exam_form', ins.rows[0].id, 'COPY', { source_id: id });
      return ins.rows[0];
    });
  }

  async listExamFormApplications(examFormId: string, q: Record<string, any>) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [Number(examFormId)];
      const clauses = ['efa.exam_form_id = $1'];
      if (q.status && q.status !== 'all') {
        params.push(String(q.status));
        clauses.push(`efa.status = $${params.length}`);
      }

      const res = await query(
        `SELECT efa.id::text, efa.exam_form_id::text, efa.student_id::text,
                s.admission_no, s.prn,
                TRIM(COALESCE(p.first_name,'') || ' ' || COALESCE(p.last_name,'')) AS student_name,
                efa.form_response_id::text, fr.answers,
                efa.status, efa.fee_amount::text, efa.gateway_order_id::text,
                efa.payment_id::text, pay.receipt_no,
                efa.acknowledged_offline, efa.submitted_at
         FROM exam_form_application efa
         JOIN student s ON s.id = efa.student_id
         JOIN person p ON p.id = s.person_id
         LEFT JOIN form_response fr ON fr.id = efa.form_response_id
         LEFT JOIN payment pay ON pay.id = efa.payment_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY efa.id DESC`,
        params
      );

      const coursesRes = await query(
        `SELECT efc.application_id::text, efc.course_id::text, efc.kind, c.code AS course_code, c.title AS course_title
         FROM exam_form_course efc
         JOIN course c ON c.id = efc.course_id
         JOIN exam_form_application efa ON efa.id = efc.application_id
         WHERE efa.exam_form_id = $1`,
        [Number(examFormId)]
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          submitted_at_ddmmyyyy: formatDdMmYyyy(r.submitted_at),
          courses: coursesRes.rows.filter((c: any) => c.application_id === r.id),
        })),
        total: res.rows.length,
      };
    });
  }

  async submitExamFormApplication(examFormId: string, dto: SubmitExamFormApplicationDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const efRes = await query(`SELECT * FROM exam_form WHERE id = $1`, [Number(examFormId)]);
      if (efRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'EXAM_FORM_NOT_FOUND', message: 'Exam form not found' }, HttpStatus.NOT_FOUND);
      }
      const ef = efRes.rows[0];
      if (!ef.accepts_responses || !ef.is_active) {
        throw new HttpException({ title: 'Form Closed', code: 'EXAM_FORM_CLOSED', message: 'Examination form is closed for responses' }, HttpStatus.BAD_REQUEST);
      }

      let studentId = dto.student_id ? Number(dto.student_id) : null;
      if (!studentId && user?.userId) {
        const sRes = await query(
          `SELECT s.id FROM student s JOIN app_user u ON u.person_id = s.person_id WHERE u.id = $1`,
          [Number(user.userId)]
        );
        studentId = sRes.rows[0]?.id || null;
      }
      if (!studentId) {
        throw new HttpException({ title: 'Student Required', code: 'STUDENT_REQUIRED', message: 'student_id is required' }, HttpStatus.BAD_REQUEST);
      }

      if (ef.fee_restriction) {
        const unpaid = await query(
          `SELECT COALESCE(SUM(balance), 0)::text AS bal FROM fee_invoice WHERE student_id = $1 AND status IN ('open','partially_paid') AND balance > 0`,
          [studentId]
        );
        if (toPaise(unpaid.rows[0]?.bal || '0') > 0n) {
          throw new HttpException(
            { title: 'Fee Restriction', code: 'EXAM_FORM_FEE_RESTRICTED', message: 'Student has unpaid institutional fees' },
            HttpStatus.FORBIDDEN
          );
        }
      }

      if (ef.attendance_restriction) {
        const att = await query(
          `SELECT COUNT(*)::int AS total,
                  COUNT(*) FILTER (WHERE status IN ('P','E'))::int AS present
           FROM attendance_record WHERE student_id = $1`,
          [studentId]
        );
        const tot = Number(att.rows[0]?.total || 0);
        const pres = Number(att.rows[0]?.present || 0);
        if (tot > 0 && (pres / tot) * 100 < 75) {
          throw new HttpException(
            { title: 'Attendance Restriction', code: 'EXAM_FORM_ATTENDANCE_RESTRICTED', message: 'Student attendance is below 75%' },
            HttpStatus.FORBIDDEN
          );
        }
      }

      let selectedCourses = Array.isArray(dto.courses) ? [...dto.courses] : [];
      if (ef.auto_select_subjects && (selectedCourses.length === 0 || ef.lock_subject_selection)) {
        const regRes = await query(
          `SELECT DISTINCT co.course_id, cr.attempt_type
           FROM course_registration cr
           JOIN course_offering co ON co.id = cr.offering_id
           WHERE cr.student_id = $1`,
          [studentId]
        );
        selectedCourses = regRes.rows.map((r: any) => ({
          course_id: r.course_id,
          kind: r.attempt_type || 'regular',
        }));
      }

      let totalFeePaise = 0n;
      if (ef.fee_applicable) {
        const fhRes = await query(
          `SELECT amount, per FROM exam_fee_head WHERE kind = 'exam' AND is_active = true ORDER BY id ASC LIMIT 1`
        );
        if (fhRes.rows[0]) {
          const headPaise = toPaise(fhRes.rows[0].amount);
          totalFeePaise =
            fhRes.rows[0].per === 'course'
              ? headPaise * BigInt(Math.max(1, selectedCourses.length))
              : headPaise;
        }
      }

      let formResponseId: number | null = null;
      if (ef.form_definition_id && dto.answers) {
        const frIns = await query(
          `INSERT INTO form_response (form_id, student_id, answers, status)
           VALUES ($1, $2, $3::jsonb, 'submitted')
           RETURNING id`,
          [ef.form_definition_id, studentId, JSON.stringify(dto.answers)]
        );
        formResponseId = Number(frIns.rows[0].id);
      }

      const appRes = await query(
        `INSERT INTO exam_form_application (
           exam_form_id, student_id, form_response_id, status, fee_amount, acknowledged_offline, submitted_at
         )
         VALUES ($1, $2, $3, 'submitted', $4::numeric(12,2), $5, now())
         ON CONFLICT (exam_form_id, student_id)
         DO UPDATE SET
           form_response_id = COALESCE(EXCLUDED.form_response_id, exam_form_application.form_response_id),
           fee_amount = EXCLUDED.fee_amount,
           acknowledged_offline = EXCLUDED.acknowledged_offline,
           status = 'submitted',
           submitted_at = now()
         RETURNING id::text, exam_form_id::text, student_id::text, status, fee_amount::text, acknowledged_offline, submitted_at`,
        [
          Number(examFormId),
          studentId,
          formResponseId,
          paiseToRupees(totalFeePaise),
          dto.acknowledged_offline === true,
        ]
      );
      const appId = Number(appRes.rows[0].id);

      await query(`DELETE FROM exam_form_course WHERE application_id = $1`, [appId]);
      for (const c of selectedCourses) {
        await query(
          `INSERT INTO exam_form_course (application_id, course_id, kind)
           VALUES ($1, $2, $3)
           ON CONFLICT DO NOTHING`,
          [appId, Number(c.course_id), c.kind || 'regular']
        );
      }

      await writeAuditInTx(query, user?.userId, 'autonomous_exam.exam_form_application', appId, 'SUBMIT', dto);
      return appRes.rows[0];
    });
  }

  async reviewExamFormApplication(applicationId: string, dto: ReviewExamFormApplicationDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const feeStr =
        dto.fee_amount !== undefined && dto.fee_amount !== null
          ? paiseToRupees(toPaise(dto.fee_amount))
          : null;
      const upd = await query(
        `UPDATE exam_form_application
         SET status = $1,
             acknowledged_offline = COALESCE($2, acknowledged_offline),
             fee_amount = COALESCE($3::numeric(12,2), fee_amount)
         WHERE id = $4
         RETURNING id::text, exam_form_id::text, student_id::text, status, fee_amount::text, acknowledged_offline, payment_id::text`,
        [dto.status, dto.acknowledged_offline ?? null, feeStr, Number(applicationId)]
      );
      if (upd.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'APPLICATION_NOT_FOUND', message: 'Application not found' }, HttpStatus.NOT_FOUND);
      }
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.exam_form_application', applicationId, 'REVIEW', dto);
      return upd.rows[0];
    });
  }

  async clearExamFormApplicationResponse(applicationId: string, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM exam_form_course WHERE application_id = $1`, [Number(applicationId)]);
      const del = await query(`DELETE FROM exam_form_application WHERE id = $1 RETURNING id::text`, [Number(applicationId)]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'APPLICATION_NOT_FOUND', message: 'Application not found' }, HttpStatus.NOT_FOUND);
      }
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.exam_form_application', applicationId, 'CLEAR_RESPONSE', null);
      return { cleared: true, id: applicationId };
    });
  }

  async createExamFormRazorpayOrder(applicationId: string, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const appRes = await query(`SELECT * FROM exam_form_application WHERE id = $1`, [Number(applicationId)]);
      if (appRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'APPLICATION_NOT_FOUND', message: 'Exam form application not found' }, HttpStatus.NOT_FOUND);
      }
      const app = appRes.rows[0];
      const paise = toPaise(app.fee_amount || '0');
      if (paise <= 0n) {
        throw new HttpException({ title: 'No Fee Due', code: 'NO_EXAM_FEE_DUE', message: 'Application has no fee payable' }, HttpStatus.BAD_REQUEST);
      }

      let accRes = await query(
        `SELECT id, public_config FROM integration_account WHERE kind = 'payment' AND LOWER(provider) = 'razorpay' AND is_active = true LIMIT 1`
      );
      if (accRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Gateway Unavailable', code: 'PAYMENT_GATEWAY_UNAVAILABLE', message: 'Razorpay integration account is not configured' },
          HttpStatus.SERVICE_UNAVAILABLE
        );
      }

      const providerOrderId = `order_exf_${crypto.randomBytes(8).toString('hex')}`;
      const amountRupees = paiseToRupees(paise);

      const ordRes = await query(
        `INSERT INTO gateway_order (account_id, amount, provider_order_id, status)
         VALUES ($1, $2::numeric(12,2), $3, 'created')
         RETURNING id::text, amount::text, provider_order_id, status`,
        [accRes.rows[0].id, amountRupees, providerOrderId]
      );

      await query(`UPDATE exam_form_application SET gateway_order_id = $1 WHERE id = $2`, [
        Number(ordRes.rows[0].id),
        Number(applicationId),
      ]);

      await writeAuditInTx(query, user?.userId, 'autonomous_exam.gateway_order', ordRes.rows[0].id, 'CREATE_RAZORPAY_ORDER', {
        application_id: applicationId,
        provider_order_id: providerOrderId,
        amount: amountRupees,
      });

      return {
        gateway_order_id: ordRes.rows[0].id,
        provider_order_id: providerOrderId,
        amount_inr: amountRupees,
        amount_paise: Number(paise),
        currency: 'INR',
        key_id: accRes.rows[0].public_config?.key_id || process.env.RAZORPAY_KEY_ID || 'rzp_test_mock_id',
      };
    });
  }

  async verifyExamFormRazorpayPayment(applicationId: string, dto: VerifyRazorpayExamPaymentDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const secret = process.env.RAZORPAY_KEY_SECRET || 'rzp_test_mock_secret';
      const expected = crypto
        .createHmac('sha256', secret)
        .update(`${dto.provider_order_id}|${dto.provider_payment_id}`)
        .digest('hex');

      if (expected !== dto.signature) {
        throw new HttpException(
          { title: 'Invalid Signature', code: 'INVALID_RAZORPAY_SIGNATURE', message: 'Razorpay signature check failed' },
          HttpStatus.BAD_REQUEST
        );
      }

      const ordRes = await query(
        `UPDATE gateway_order
         SET provider_payment_id = $1, signature_verified = true, status = 'paid'
         WHERE provider_order_id = $2
         RETURNING *`,
        [dto.provider_payment_id, dto.provider_order_id]
      );
      if (ordRes.rows.length === 0) {
        throw new HttpException({ title: 'Order Not Found', code: 'GATEWAY_ORDER_NOT_FOUND', message: 'Razorpay order not found' }, HttpStatus.NOT_FOUND);
      }
      const ord = ordRes.rows[0];

      const appRes = await query(
        `SELECT efa.id, efa.student_id, s.person_id
         FROM exam_form_application efa
         JOIN student s ON s.id = efa.student_id
         WHERE efa.id = $1`,
        [Number(applicationId)]
      );

      const receiptNo = await nextSeriesNumberInTx(query, 'exam_fee_receipt', 'EXF-');
      const payIns = await query(
        `INSERT INTO payment (receipt_no, payer_person_id, amount, mode, gateway_ref, collected_by)
         VALUES ($1, $2, $3::numeric(12,2), 'upi', $4, $5)
         RETURNING id::text, receipt_no, amount::text`,
        [
          receiptNo,
          appRes.rows[0]?.person_id || null,
          ord.amount,
          dto.provider_payment_id,
          user?.userId ? Number(user.userId) : null,
        ]
      );

      await query(`UPDATE gateway_order SET payment_id = $1 WHERE id = $2`, [Number(payIns.rows[0].id), ord.id]);
      await query(
        `UPDATE exam_form_application SET payment_id = $1, status = 'approved' WHERE id = $2`,
        [Number(payIns.rows[0].id), Number(applicationId)]
      );

      await writeAuditInTx(query, user?.userId, 'autonomous_exam.payment', payIns.rows[0].id, 'VERIFY_RAZORPAY_PAYMENT', {
        application_id: applicationId,
        receipt_no: receiptNo,
      });

      return {
        verified: true,
        payment_id: payIns.rows[0].id,
        receipt_no: payIns.rows[0].receipt_no,
        amount: payIns.rows[0].amount,
      };
    });
  }

  async handleRazorpayWebhook(payload: Record<string, any>) {
    return this.tenantDb.execute(async ({ query }) => {
      const eventId = String(payload.id || `evt_${crypto.randomBytes(6).toString('hex')}`);
      const eventType = String(payload.event || 'payment.captured');

      const whRes = await query(
        `INSERT INTO webhook_event (provider, event_id, event_type, payload, processed_at)
         VALUES ('razorpay', $1, $2, $3::jsonb, now())
         ON CONFLICT (provider, event_id) DO NOTHING
         RETURNING id`,
        [eventId, eventType, JSON.stringify(payload)]
      );
      if (whRes.rows.length === 0) {
        return { duplicate: true, event_id: eventId };
      }

      const providerOrderId = payload?.payload?.payment?.entity?.order_id;
      const providerPaymentId = payload?.payload?.payment?.entity?.id;
      if (providerOrderId) {
        const ordRes = await query(
          `UPDATE gateway_order
           SET provider_payment_id = COALESCE($1, provider_payment_id),
               signature_verified = true,
               status = CASE WHEN $2 = 'refund.processed' THEN 'refunded' ELSE 'paid' END
           WHERE provider_order_id = $3
           RETURNING *`,
          [providerPaymentId || null, eventType, providerOrderId]
        );
        if (ordRes.rows[0] && ordRes.rows[0].status === 'paid' && !ordRes.rows[0].payment_id) {
          const receiptNo = await nextSeriesNumberInTx(query, 'exam_fee_receipt', 'EXF-');
          const payIns = await query(
            `INSERT INTO payment (receipt_no, amount, mode, gateway_ref)
             VALUES ($1, $2::numeric(12,2), 'upi', $3)
             RETURNING id`,
            [receiptNo, ordRes.rows[0].amount, providerPaymentId || providerOrderId]
          );
          await query(`UPDATE gateway_order SET payment_id = $1 WHERE id = $2`, [payIns.rows[0].id, ordRes.rows[0].id]);
          await query(
            `UPDATE exam_form_application SET payment_id = $1, status = 'approved' WHERE gateway_order_id = $2 AND payment_id IS NULL`,
            [payIns.rows[0].id, ordRes.rows[0].id]
          );
        }
      }

      return { processed: true, event_id: eventId };
    });
  }

  /**
   * Payment Receipt Generation – Automated Cron Job Implementation
   */
  async reconcilePendingExamFormReceipts(user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const pendingRes = await query(
        `SELECT efa.id AS application_id, go.id AS gateway_order_id, go.amount, go.provider_payment_id, s.person_id
         FROM exam_form_application efa
         JOIN gateway_order go ON go.id = efa.gateway_order_id
         JOIN student s ON s.id = efa.student_id
         WHERE go.status = 'paid' AND efa.payment_id IS NULL`
      );

      let generated = 0;
      for (const row of pendingRes.rows) {
        const receiptNo = await nextSeriesNumberInTx(query, 'exam_fee_receipt', 'EXF-');
        const payIns = await query(
          `INSERT INTO payment (receipt_no, payer_person_id, amount, mode, gateway_ref)
           VALUES ($1, $2, $3::numeric(12,2), 'upi', $4)
           RETURNING id`,
          [receiptNo, row.person_id, row.amount, row.provider_payment_id || `cron_${row.gateway_order_id}`]
        );
        await query(`UPDATE gateway_order SET payment_id = $1 WHERE id = $2`, [payIns.rows[0].id, row.gateway_order_id]);
        await query(`UPDATE exam_form_application SET payment_id = $1, status = 'approved' WHERE id = $2`, [
          payIns.rows[0].id,
          row.application_id,
        ]);
        generated++;
      }

      await writeAuditInTx(query, user?.userId, 'autonomous_exam.receipt_cron', null, 'RECONCILE_RECEIPTS', { generated });
      return { reconciled_receipts: generated };
    });
  }

  // =========================================================================
  // 2. RESULTS ENGINE (Business Rules 4, 5, 6) & PUBLIC RESULT WEBSITE
  // =========================================================================

  async listExamResults(q: Record<string, any>) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const clauses = ['1=1'];
      if (q.exam_session_id) {
        params.push(Number(q.exam_session_id));
        clauses.push(`er.exam_session_id = $${params.length}`);
      }
      if (q.status && q.status !== 'all') {
        params.push(String(q.status));
        clauses.push(`er.status = $${params.length}`);
      }
      if (q.is_active !== undefined && q.is_active !== '' && q.is_active !== 'all') {
        params.push(String(q.is_active) === 'true');
        clauses.push(`er.is_active = $${params.length}`);
      }
      if (q.backlog_only === 'true') {
        clauses.push(
          `EXISTS (SELECT 1 FROM course_result cr WHERE cr.exam_result_id = er.id AND cr.result = 'fail')`
        );
      }
      if (q.search && String(q.search).trim()) {
        params.push(`%${String(q.search).trim()}%`);
        clauses.push(`(er.title ILIKE $${params.length} OR es.title ILIKE $${params.length})`);
      }

      const res = await query(
        `SELECT er.id::text, er.exam_session_id::text, es.title AS exam_session_title,
                er.assessment_id::text, a.title AS assessment_title,
                er.title, er.result_type_id::text, lv.label AS result_type_label,
                er.template_id::text, rt.name AS template_name,
                er.is_external, er.consider_for_sgpa, er.status,
                er.published_at, er.website_slug, er.is_active,
                er.workflow_instance_id::text, er.parent_result_id::text,
                (SELECT COUNT(*)::int FROM course_result cr WHERE cr.exam_result_id = er.id) AS course_results_count,
                (SELECT COUNT(*)::int FROM course_result cr WHERE cr.exam_result_id = er.id AND cr.result = 'pass') AS pass_count,
                (SELECT COUNT(*)::int FROM course_result cr WHERE cr.exam_result_id = er.id AND cr.result = 'fail') AS backlog_count
         FROM exam_result er
         JOIN exam_session es ON es.id = er.exam_session_id
         LEFT JOIN assessment a ON a.id = er.assessment_id
         LEFT JOIN lookup_value lv ON lv.id = er.result_type_id
         LEFT JOIN result_template rt ON rt.id = er.template_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY er.id DESC`,
        params
      );

      return {
        data: res.rows.map((r: any) => ({
          ...r,
          published_at_ddmmyyyy: formatDdMmYyyy(r.published_at),
        })),
        total: res.rows.length,
      };
    });
  }

  async createExamResult(dto: CreateExamResultDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const slug =
        dto.website_slug?.trim() ||
        `res-${dto.title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}-${crypto.randomBytes(3).toString('hex')}`;
      const ins = await query(
        `INSERT INTO exam_result (
           exam_session_id, assessment_id, title, result_type_id, template_id,
           is_external, consider_for_sgpa, status, website_slug, is_active, parent_result_id
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'draft', $8, $9, $10)
         RETURNING id::text, exam_session_id::text, assessment_id::text, title,
                   is_external, consider_for_sgpa, status, website_slug, is_active`,
        [
          Number(dto.exam_session_id),
          dto.assessment_id ? Number(dto.assessment_id) : null,
          dto.title.trim(),
          dto.result_type_id ? Number(dto.result_type_id) : null,
          dto.template_id ? Number(dto.template_id) : null,
          dto.is_external !== false,
          dto.consider_for_sgpa !== false,
          slug,
          dto.is_active !== false,
          dto.parent_result_id ? Number(dto.parent_result_id) : null,
        ]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.exam_result', ins.rows[0].id, 'CREATE', dto);
      return ins.rows[0];
    });
  }

  async updateExamResult(id: string, dto: UpdateExamResultDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(`SELECT * FROM exam_result WHERE id = $1`, [Number(id)]);
      if (curRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'EXAM_RESULT_NOT_FOUND', message: 'Exam result not found' }, HttpStatus.NOT_FOUND);
      }
      const cur = curRes.rows[0];
      this.assertResultNotLocked(cur.status);

      const upd = await query(
        `UPDATE exam_result
         SET exam_session_id = $1,
             assessment_id = $2,
             title = $3,
             result_type_id = $4,
             template_id = $5,
             is_external = $6,
             consider_for_sgpa = $7,
             website_slug = $8,
             is_active = $9
         WHERE id = $10
         RETURNING id::text, exam_session_id::text, assessment_id::text, title,
                   is_external, consider_for_sgpa, status, website_slug, is_active`,
        [
          dto.exam_session_id !== undefined ? Number(dto.exam_session_id) : cur.exam_session_id,
          dto.assessment_id !== undefined ? (dto.assessment_id ? Number(dto.assessment_id) : null) : cur.assessment_id,
          dto.title !== undefined ? dto.title.trim() : cur.title,
          dto.result_type_id !== undefined ? (dto.result_type_id ? Number(dto.result_type_id) : null) : cur.result_type_id,
          dto.template_id !== undefined ? (dto.template_id ? Number(dto.template_id) : null) : cur.template_id,
          dto.is_external !== undefined ? dto.is_external : cur.is_external,
          dto.consider_for_sgpa !== undefined ? dto.consider_for_sgpa : cur.consider_for_sgpa,
          dto.website_slug !== undefined ? dto.website_slug : cur.website_slug,
          dto.is_active !== undefined ? dto.is_active : cur.is_active,
          Number(id),
        ]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.exam_result', id, 'UPDATE', dto);
      return upd.rows[0];
    });
  }

  async getExamResultDetail(id: string) {
    return this.tenantDb.execute(async ({ query }) => this.getExamResultDetailInTx(query, id));
  }

  private async getExamResultDetailInTx(query: (sql: string, params?: any[]) => Promise<any>, id: string) {
    if (!Number.isFinite(Number(id)) || Number(id) <= 0) {
      throw new HttpException({ title: 'Not Found', code: 'EXAM_RESULT_NOT_FOUND', message: 'Exam result not found' }, HttpStatus.NOT_FOUND);
    }
    const erRes = await query(
        `SELECT er.id::text, er.exam_session_id::text, es.title AS exam_session_title,
                er.assessment_id::text, a.title AS assessment_title,
                er.title, er.result_type_id::text, er.template_id::text,
                er.is_external, er.consider_for_sgpa, er.status, er.published_at,
                er.website_slug, er.is_active, er.workflow_instance_id::text, er.parent_result_id::text
         FROM exam_result er
         JOIN exam_session es ON es.id = er.exam_session_id
         LEFT JOIN assessment a ON a.id = er.assessment_id
         WHERE er.id = $1`,
        [Number(id)]
      );
      if (erRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'EXAM_RESULT_NOT_FOUND', message: 'Exam result not found' }, HttpStatus.NOT_FOUND);
      }
      const er = erRes.rows[0];

      const courseRes = await query(
        `SELECT cr.id::text AS course_result_id, cr.registration_id::text,
                reg.student_id::text, reg.attempt_type,
                s.admission_no, s.prn, s.roll_no,
                TRIM(COALESCE(p.first_name,'') || ' ' || COALESCE(p.last_name,'')) AS student_name,
                c.id::text AS course_id, c.code AS course_code, c.title AS course_title, c.credits::text,
                cr.internal_marks::text, cr.external_marks::text, cr.total_marks::text,
                COALESCE((SELECT SUM(ga.marks) FROM grace_award ga WHERE ga.course_result_id = cr.id), 0)::text AS grace_marks,
                (SELECT STRING_AGG(ga.rule_code, ',') FROM grace_award ga WHERE ga.course_result_id = cr.id) AS grace_rules,
                cr.grade, cr.grade_points::text, cr.result, cr.locked_at
         FROM course_result cr
         JOIN course_registration reg ON reg.id = cr.registration_id
         JOIN student s ON s.id = reg.student_id
         JOIN person p ON p.id = s.person_id
         JOIN course_offering co ON co.id = reg.offering_id
         JOIN course c ON c.id = co.course_id
         WHERE cr.exam_result_id = $1
         ORDER BY COALESCE(s.serial_no, 999999) ASC, c.code ASC`,
        [Number(id)]
      );

      const termRes = await query(
        `SELECT tr.id::text, tr.student_id::text, tr.term_id::text, t.name AS term_name,
                s.admission_no, s.prn,
                TRIM(COALESCE(p.first_name,'') || ' ' || COALESCE(p.last_name,'')) AS student_name,
                tr.sgpa::text, tr.cgpa::text, tr.credits_earned::text, tr.published_at
         FROM term_result tr
         JOIN student s ON s.id = tr.student_id
         JOIN person p ON p.id = s.person_id
         JOIN term t ON t.id = tr.term_id
         WHERE tr.exam_result_id = $1
         ORDER BY tr.sgpa DESC NULLS LAST, s.admission_no ASC`,
        [Number(id)]
      );

      const linkedHistory = await query(
        `SELECT id::text, title, status, published_at FROM exam_result WHERE parent_result_id = $1 OR id = $2 ORDER BY id ASC`,
        [Number(id), er.parent_result_id ? Number(er.parent_result_id) : -1]
      );

      // Compute course-wise Standard Deviation summary
      const byCourse = new Map<string, { course_code: string; course_title: string; scores: number[] }>();
      for (const row of courseRes.rows) {
        const cur = byCourse.get(row.course_id) || {
          course_code: row.course_code,
          course_title: row.course_title,
          scores: [] as number[],
        };
        if (row.total_marks !== null && row.total_marks !== undefined) {
          cur.scores.push(Number(row.total_marks));
        }
        byCourse.set(row.course_id, cur);
      }
      const course_statistics = Array.from(byCourse.entries()).map(([cid, info]) => ({
        course_id: cid,
        course_code: info.course_code,
        course_title: info.course_title,
        ...computeCourseStatistics(info.scores),
      }));

      return {
        ...er,
        course_results: courseRes.rows.map((r: any) => ({
          ...r,
          pass_fail_label: r.result === 'pass' ? 'PASS' : 'FAIL',
          effective_marks: (Number(r.total_marks || 0) + Number(r.grace_marks || 0)).toFixed(2),
          applied_grace_symbol: Number(r.grace_marks || 0) > 0 ? '*' : '',
        })),
        term_results: termRes.rows,
        course_statistics,
        linked_results: linkedHistory.rows,
      };
  }

  /**
   * Business Rules 4, 5, 6:
   * - Locked result cannot be recalculated (RESULT_LOCKED)
   * - Relative grading uses mean and standard deviation per course
   * - Grace marks follow grace_mark_rule caps and are stored separately in grace_award from raw marks
   * - SGPA/CGPA use only courses with consider_for_sgpa = true (and not exclude_credit_based_sgpa)
   */
  async calculateExamResult(id: string, dto: CalculateResultDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const erRes = await query(`SELECT * FROM exam_result WHERE id = $1`, [Number(id)]);
      if (erRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'EXAM_RESULT_NOT_FOUND', message: 'Exam result not found' }, HttpStatus.NOT_FOUND);
      }
      const er = erRes.rows[0];

      // Business Rule 4: A locked result cannot be recalculated!
      this.assertResultNotLocked(er.status);

      const generalSettings = await this.settingsService.getGeneralSettingsInTx(query);
      const assessmentTypeIdRes: { rows: any[] } = er.assessment_id
        ? await query(`SELECT assessment_type_id FROM assessment WHERE id = $1`, [er.assessment_id])
        : { rows: [] };
      const assessmentTypeId = assessmentTypeIdRes.rows[0]?.assessment_type_id || null;

      // Gather attempts for this assessment (or all offerings in the session)
      const attemptsRes = await query(
        `SELECT ea.student_id, ep.offering_id, ep.max_marks, ep.pass_marks,
                e.category, ea.status AS attempt_status, COALESCE(ea.total_marks, 0) AS marks,
                co.course_id, co.term_id, c.credits
         FROM exam_attempt ea
         JOIN exam_paper ep ON ep.id = ea.paper_id
         JOIN exam e ON e.id = ep.exam_id
         JOIN course_offering co ON co.id = ep.offering_id
         JOIN course c ON c.id = co.course_id
         WHERE ($1::bigint IS NULL OR e.assessment_id = $1)
         ORDER BY ea.id ASC`,
        [er.assessment_id || null]
      );

      // Ensure course_registration rows exist for each (student_id, offering_id)
      const grouped = new Map<
        string,
        {
          student_id: number;
          offering_id: number;
          course_id: number;
          term_id: number;
          credits: string;
          internal_marks: number;
          external_marks: number;
          max_marks: number;
          pass_marks: number;
          is_absent: boolean;
        }
      >();

      for (const att of attemptsRes.rows) {
        const key = `${att.student_id}:${att.offering_id}`;
        const cur = grouped.get(key) || {
          student_id: Number(att.student_id),
          offering_id: Number(att.offering_id),
          course_id: Number(att.course_id),
          term_id: Number(att.term_id),
          credits: String(att.credits),
          internal_marks: 0,
          external_marks: 0,
          max_marks: 0,
          pass_marks: 0,
          is_absent: false,
        };
        if (att.category === 'internal' || att.category === 'quiz' || att.category === 'assignment') {
          cur.internal_marks += Number(att.marks);
        } else {
          cur.external_marks += Number(att.marks);
        }
        cur.max_marks += Number(att.max_marks || 100);
        cur.pass_marks += Number(att.pass_marks || 40);
        if (att.attempt_status === 'absent') cur.is_absent = true;
        grouped.set(key, cur);
      }

      // Also include any pre-existing course_result rows already linked to this exam_result if no attempts
      if (grouped.size === 0) {
        const existingCr = await query(
          `SELECT cr.id, reg.student_id, reg.offering_id, co.course_id, co.term_id, c.credits,
                  COALESCE(cr.internal_marks, 0) AS internal_marks,
                  COALESCE(cr.external_marks, 0) AS external_marks
           FROM course_result cr
           JOIN course_registration reg ON reg.id = cr.registration_id
           JOIN course_offering co ON co.id = reg.offering_id
           JOIN course c ON c.id = co.course_id
           WHERE cr.exam_result_id = $1`,
          [Number(id)]
        );
        for (const r of existingCr.rows) {
          grouped.set(`${r.student_id}:${r.offering_id}`, {
            student_id: Number(r.student_id),
            offering_id: Number(r.offering_id),
            course_id: Number(r.course_id),
            term_id: Number(r.term_id),
            credits: String(r.credits),
            internal_marks: Number(r.internal_marks),
            external_marks: Number(r.external_marks),
            max_marks: 100,
            pass_marks: 40,
            is_absent: false,
          });
        }
      }

      // Load course settings, grade patterns & bands, grace rules
      const cesRes = await query(`SELECT * FROM course_exam_setting`);
      const cesByCourse = new Map<number, any>();
      for (const c of cesRes.rows) {
        if (!assessmentTypeId || Number(c.assessment_type_id) === Number(assessmentTypeId) || !cesByCourse.has(Number(c.course_id))) {
          cesByCourse.set(Number(c.course_id), c);
        }
      }

      const gpRes = await query(`SELECT * FROM grade_pattern WHERE is_active = true ORDER BY id ASC`);
      const gpBandsRes = await query(`SELECT * FROM grade_pattern_band ORDER BY min_value DESC`);
      const penaltiesRes = await query(`SELECT * FROM grade_penalty`);
      const penaltyMap = new Map<number, any>(penaltiesRes.rows.map((p: any) => [Number(p.id), p]));

      const graceRuleRes = await query(
        `SELECT * FROM grace_mark_rule WHERE is_active = true AND grace_type = 'passing' ORDER BY id ASC LIMIT 1`
      );
      const passingGraceRule = graceRuleRes.rows[0] || null;

      // Group raw percentage scores per course for Relative Grading (Mean & Standard Deviation per course)
      const courseScores = new Map<number, number[]>();
      for (const item of grouped.values()) {
        const rawTotal = item.internal_marks + item.external_marks;
        const pct = item.max_marks > 0 ? (rawTotal / item.max_marks) * 100 : rawTotal;
        const arr = courseScores.get(item.course_id) || [];
        arr.push(pct);
        courseScores.set(item.course_id, arr);
      }

      // Track per-student grace usage for term cap
      const studentTermGrace = new Map<number, number>();
      const affectedStudents = new Set<number>();
      const studentTermMap = new Map<number, number>();

      for (const item of grouped.values()) {
        affectedStudents.add(item.student_id);
        studentTermMap.set(item.student_id, item.term_id);

        const regUpsert = await query(
          `INSERT INTO course_registration (student_id, offering_id, attempt_type)
           VALUES ($1, $2, 'regular')
           ON CONFLICT (student_id, offering_id) DO UPDATE SET student_id = EXCLUDED.student_id
           RETURNING id, attempt_type`,
          [item.student_id, item.offering_id]
        );
        const registrationId = Number(regUpsert.rows[0].id);
        const attemptType = regUpsert.rows[0].attempt_type;

        const ces = cesByCourse.get(item.course_id);
        const chosenGpId = dto.grade_pattern_id
          ? Number(dto.grade_pattern_id)
          : ces?.grade_pattern_id
          ? Number(ces.grade_pattern_id)
          : gpRes.rows[0]?.id
          ? Number(gpRes.rows[0].id)
          : null;
        const chosenGp = gpRes.rows.find((g: any) => Number(g.id) === chosenGpId) || gpRes.rows[0];
        const bands = gpBandsRes.rows.filter((b: any) => Number(b.grade_pattern_id) === Number(chosenGp?.id));

        // Raw marks stored untouched in course_result (Business Rule 6)
        const rawTotal = Number((item.internal_marks + item.external_marks).toFixed(2));
        const passThreshold = item.pass_marks > 0 ? item.pass_marks : 40;

        // Upsert raw course_result first so we have course_result.id for separate grace_award
        const crUpsert = await query(
          `INSERT INTO course_result (registration_id, internal_marks, external_marks, total_marks, exam_result_id)
           VALUES ($1, $2::numeric(6,2), $3::numeric(6,2), $4::numeric(6,2), $5)
           ON CONFLICT (registration_id)
           DO UPDATE SET
             internal_marks = EXCLUDED.internal_marks,
             external_marks = EXCLUDED.external_marks,
             total_marks = EXCLUDED.total_marks,
             exam_result_id = EXCLUDED.exam_result_id
           RETURNING id`,
          [registrationId, item.internal_marks, item.external_marks, rawTotal, Number(id)]
        );
        const courseResultId = Number(crUpsert.rows[0].id);

        // Check existing or auto-awarded grace marks (stored ONLY in grace_award!)
        let graceMarks = 0;
        const exGrace = await query(`SELECT COALESCE(SUM(marks), 0) AS gm FROM grace_award WHERE course_result_id = $1`, [
          courseResultId,
        ]);
        graceMarks = Number(exGrace.rows[0]?.gm || 0);

        if (
          graceMarks === 0 &&
          dto.apply_grace_marks &&
          generalSettings.grace_marks_enabled &&
          passingGraceRule &&
          !item.is_absent &&
          rawTotal < passThreshold
        ) {
          const deficit = Number((passThreshold - rawTotal).toFixed(2));
          const maxPerCourse = Number(passingGraceRule.rule?.max_per_course ?? 5);
          const maxPerTerm = Number(passingGraceRule.rule?.max_per_term ?? 10);
          const usedInTerm = studentTermGrace.get(item.student_id) || 0;

          if (deficit > 0 && deficit <= maxPerCourse && usedInTerm + deficit <= maxPerTerm) {
            await query(
              `INSERT INTO grace_award (course_result_id, marks, rule_code, approved_by)
               VALUES ($1, $2::numeric(5,2), $3, $4)`,
              [courseResultId, deficit, 'passing', user?.userId ? Number(user.userId) : null]
            );
            graceMarks = deficit;
            studentTermGrace.set(item.student_id, usedInTerm + deficit);
          }
        }

        const effectiveMarks = rawTotal + graceMarks;
        const effectivePct = item.max_marks > 0 ? (effectiveMarks / item.max_marks) * 100 : effectiveMarks;

        let grade = 'F';
        let gradePoints = '0.00';
        let resultStatus: 'pass' | 'fail' | 'absent' = item.is_absent ? 'absent' : 'fail';

        if (!item.is_absent) {
          if (chosenGp?.kind === 'relative') {
            const rel = evaluateRelativeGrade(
              effectivePct,
              courseScores.get(item.course_id) || [effectivePct],
              {
                ...(chosenGp.relative_method || {}),
                min_pass_marks: item.max_marks > 0 ? (passThreshold / item.max_marks) * 100 : passThreshold,
              },
              bands as any
            );
            grade = rel.grade;
            gradePoints = rel.gradePoint;
            resultStatus = rel.isPass && effectiveMarks >= passThreshold ? 'pass' : 'fail';
          } else if (bands.length > 0) {
            const matched = bands.find(
              (b: any) => effectivePct >= Number(b.min_value) && effectivePct <= Number(b.max_value)
            );
            if (matched) {
              grade = matched.grade;
              gradePoints = Number(matched.grade_point).toFixed(2);
              resultStatus = matched.is_pass && effectiveMarks >= passThreshold ? 'pass' : 'fail';
            } else if (effectiveMarks >= passThreshold) {
              grade = 'P';
              gradePoints = '5.00';
              resultStatus = 'pass';
            }
          } else {
            // Standard 10-point fallback
            if (effectiveMarks < passThreshold) {
              grade = 'F';
              gradePoints = '0.00';
              resultStatus = 'fail';
            } else if (effectivePct >= 90) {
              grade = 'O';
              gradePoints = '10.00';
              resultStatus = 'pass';
            } else if (effectivePct >= 80) {
              grade = 'A+';
              gradePoints = '9.00';
              resultStatus = 'pass';
            } else if (effectivePct >= 70) {
              grade = 'A';
              gradePoints = '8.00';
              resultStatus = 'pass';
            } else if (effectivePct >= 60) {
              grade = 'B+';
              gradePoints = '7.00';
              resultStatus = 'pass';
            } else if (effectivePct >= 50) {
              grade = 'B';
              gradePoints = '6.00';
              resultStatus = 'pass';
            } else {
              grade = 'P';
              gradePoints = '4.00';
              resultStatus = 'pass';
            }
          }

          // Apply Grade Penalty for backlog attempts if configured
          if (resultStatus === 'pass' && attemptType === 'backlog' && ces?.grade_penalty_id) {
            const pen = penaltyMap.get(Number(ces.grade_penalty_id));
            if (pen?.config?.max_grade_point !== undefined && Number(gradePoints) > Number(pen.config.max_grade_point)) {
              gradePoints = Number(pen.config.max_grade_point).toFixed(2);
              if (pen.config.max_grade) grade = String(pen.config.max_grade);
            }
          }
        }

        // Update grade, grade_points, result (keeping raw total_marks unmodified!)
        await query(
          `UPDATE course_result
           SET grade = $1, grade_points = $2::numeric(4,2), result = $3
           WHERE id = $4`,
          [grade, gradePoints, resultStatus, courseResultId]
        );
      }

      // Business Rule 5: Recompute SGPA & CGPA using ONLY courses with consider_for_sgpa = true (and not excluded)
      await this.recomputeSgpaCgpaInTx(query, Number(id), Array.from(affectedStudents), studentTermMap, er.consider_for_sgpa);

      const nextStatus = er.status === 'draft' ? 'calculated' : er.status;
      await query(`UPDATE exam_result SET status = $1 WHERE id = $2`, [nextStatus, Number(id)]);

      await writeAuditInTx(query, user?.userId, 'autonomous_exam.exam_result', id, 'CALCULATE_RESULT', {
        students_calculated: affectedStudents.size,
        status: nextStatus,
      });

      return this.getExamResultDetailInTx(query, id);
    });
  }

  private async recomputeSgpaCgpaInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    examResultId: number,
    studentIds: number[],
    studentTermMap: Map<number, number>,
    resultConsiderSgpa: boolean
  ) {
    for (const sid of studentIds) {
      let termId = studentTermMap.get(sid);
      if (!termId) {
        const tFallback = await query(`SELECT id FROM term ORDER BY seq DESC, id DESC LIMIT 1`);
        termId = Number(tFallback.rows[0]?.id);
      }
      if (!termId) continue;

      // Current term courses for SGPA
      const termCoursesRes = await query(
        `SELECT cr.grade_points::text, cr.result,
                COALESCE(ces.applicable_credits, c.credits)::text AS credits,
                COALESCE(ces.consider_for_sgpa, true) AS course_consider_sgpa,
                COALESCE(ces.exclude_credit_based_sgpa, false) AS exclude_sgpa
         FROM course_result cr
         JOIN course_registration reg ON reg.id = cr.registration_id
         JOIN course_offering co ON co.id = reg.offering_id
         JOIN course c ON c.id = co.course_id
         LEFT JOIN LATERAL (
           SELECT * FROM course_exam_setting s WHERE s.course_id = c.id ORDER BY s.id ASC LIMIT 1
         ) ces ON true
         WHERE reg.student_id = $1 AND co.term_id = $2`,
        [sid, termId]
      );

      const sgpaEligible = resultConsiderSgpa
        ? termCoursesRes.rows.filter(
            (r: any) => r.course_consider_sgpa === true && r.exclude_sgpa === false && Number(r.credits) > 0
          )
        : [];

      const { gpa: sgpa } = computeWeightedGpa(
        sgpaEligible.map((r: any) => ({ credits: r.credits, gradePoints: r.grade_points || '0' }))
      );

      const creditsEarnedNum = termCoursesRes.rows
        .filter((r: any) => r.result === 'pass')
        .reduce((acc: number, r: any) => acc + Number(r.credits || 0), 0);

      // All terms courses for CGPA
      const allCoursesRes = await query(
        `SELECT cr.grade_points::text,
                COALESCE(ces.applicable_credits, c.credits)::text AS credits,
                COALESCE(ces.consider_for_sgpa, true) AS course_consider_sgpa,
                COALESCE(ces.exclude_credit_based_sgpa, false) AS exclude_sgpa,
                COALESCE(er2.consider_for_sgpa, true) AS er_consider
         FROM course_result cr
         JOIN course_registration reg ON reg.id = cr.registration_id
         JOIN course_offering co ON co.id = reg.offering_id
         JOIN course c ON c.id = co.course_id
         LEFT JOIN exam_result er2 ON er2.id = cr.exam_result_id
         LEFT JOIN LATERAL (
           SELECT * FROM course_exam_setting s WHERE s.course_id = c.id ORDER BY s.id ASC LIMIT 1
         ) ces ON true
         WHERE reg.student_id = $1`,
        [sid]
      );

      const cgpaEligible = allCoursesRes.rows.filter(
        (r: any) =>
          r.er_consider === true &&
          r.course_consider_sgpa === true &&
          r.exclude_sgpa === false &&
          Number(r.credits) > 0
      );
      const { gpa: cgpa } = computeWeightedGpa(
        cgpaEligible.map((r: any) => ({ credits: r.credits, gradePoints: r.grade_points || '0' }))
      );

      await query(
        `INSERT INTO term_result (student_id, term_id, sgpa, cgpa, credits_earned, exam_result_id)
         VALUES ($1, $2, $3::numeric(4,2), $4::numeric(4,2), $5::numeric(5,1), $6)
         ON CONFLICT (student_id, term_id)
         DO UPDATE SET
           sgpa = EXCLUDED.sgpa,
           cgpa = EXCLUDED.cgpa,
           credits_earned = EXCLUDED.credits_earned,
           exam_result_id = EXCLUDED.exam_result_id`,
        [sid, termId, sgpa, cgpa, creditsEarnedNum.toFixed(1), examResultId]
      );
    }
  }

  /**
   * Business Rule 6: Award grace marks explicitly, enforcing grace_mark_rule caps and storing separately from raw marks.
   */
  async awardGraceMarks(resultId: string, dto: AwardGraceMarksDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const erRes = await query(`SELECT * FROM exam_result WHERE id = $1`, [Number(resultId)]);
      if (erRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'EXAM_RESULT_NOT_FOUND', message: 'Exam result not found' }, HttpStatus.NOT_FOUND);
      }
      this.assertResultNotLocked(erRes.rows[0].status);

      const crRes = await query(
        `SELECT cr.*, reg.student_id, co.term_id, co.course_id
         FROM course_result cr
         JOIN course_registration reg ON reg.id = cr.registration_id
         JOIN course_offering co ON co.id = reg.offering_id
         WHERE cr.id = $1`,
        [Number(dto.course_result_id)]
      );
      if (crRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'COURSE_RESULT_NOT_FOUND', message: 'Course result not found' }, HttpStatus.NOT_FOUND);
      }
      const cr = crRes.rows[0];

      const ruleRes = await query(
        `SELECT * FROM grace_mark_rule WHERE grace_type = $1 AND is_active = true ORDER BY id ASC LIMIT 1`,
        [dto.rule_code.trim()]
      );
      if (ruleRes.rows.length === 0) {
        throw new HttpException({ title: 'Rule Not Found', code: 'GRACE_RULE_NOT_FOUND', message: `Active grace mark rule '${dto.rule_code}' not found` }, HttpStatus.NOT_FOUND);
      }
      const rule = ruleRes.rows[0].rule || {};
      const requestedMarks = Number(dto.marks);
      const maxPerCourse = Number(rule.max_per_course ?? 5);
      const maxPerTerm = Number(rule.max_per_term ?? 10);

      const existingCourseGraceRes = await query(
        `SELECT COALESCE(SUM(marks), 0) AS gm FROM grace_award WHERE course_result_id = $1`,
        [cr.id]
      );
      const existingCourseGrace = Number(existingCourseGraceRes.rows[0]?.gm || 0);
      if (requestedMarks <= 0 || existingCourseGrace + requestedMarks > maxPerCourse) {
        throw new HttpException(
          {
            title: 'Grace Mark Cap Exceeded',
            code: 'GRACE_MARK_CAP_EXCEEDED',
            message: `Grace marks (${existingCourseGrace + requestedMarks}) exceed per-course cap (${maxPerCourse})`,
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const existingTermGraceRes = await query(
        `SELECT COALESCE(SUM(ga.marks), 0) AS gm
         FROM grace_award ga
         JOIN course_result cr2 ON cr2.id = ga.course_result_id
         JOIN course_registration reg2 ON reg2.id = cr2.registration_id
         JOIN course_offering co2 ON co2.id = reg2.offering_id
         WHERE reg2.student_id = $1 AND co2.term_id = $2`,
        [cr.student_id, cr.term_id]
      );
      const existingTermGrace = Number(existingTermGraceRes.rows[0]?.gm || 0);
      if (existingTermGrace + requestedMarks > maxPerTerm) {
        throw new HttpException(
          {
            title: 'Term Grace Mark Cap Exceeded',
            code: 'GRACE_MARK_CAP_EXCEEDED',
            message: `Cumulative term grace marks (${existingTermGrace + requestedMarks}) exceed term cap (${maxPerTerm})`,
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const gaIns = await query(
        `INSERT INTO grace_award (course_result_id, marks, rule_code, approved_by)
         VALUES ($1, $2::numeric(5,2), $3, $4)
         RETURNING id::text, course_result_id::text, marks::text, rule_code`,
        [cr.id, requestedMarks, dto.rule_code.trim(), user?.userId ? Number(user.userId) : null]
      );

      // Update pass/grade using raw total_marks + grace marks WITHOUT altering raw total_marks!
      const rawTotal = Number(cr.total_marks || 0);
      const effective = rawTotal + existingCourseGrace + requestedMarks;
      if (effective >= 40 && cr.result === 'fail') {
        await query(`UPDATE course_result SET result = 'pass', grade = 'P', grade_points = 4.00 WHERE id = $1`, [cr.id]);
        await this.recomputeSgpaCgpaInTx(
          query,
          Number(resultId),
          [Number(cr.student_id)],
          new Map([[Number(cr.student_id), Number(cr.term_id)]]),
          erRes.rows[0].consider_for_sgpa
        );
      }

      await writeAuditInTx(query, user?.userId, 'autonomous_exam.grace_award', gaIns.rows[0].id, 'AWARD_GRACE', dto);
      return {
        ...gaIns.rows[0],
        raw_total_marks: cr.total_marks,
        effective_marks: effective.toFixed(2),
      };
    });
  }

  /**
   * Business Rule 4 Lifecycle Transitions:
   * draft -> calculated -> pending_approval -> approved -> published -> locked
   */
  async sendResultForApproval(id: string, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const erRes = await query(`SELECT * FROM exam_result WHERE id = $1`, [Number(id)]);
      if (erRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'EXAM_RESULT_NOT_FOUND', message: 'Result not found' }, HttpStatus.NOT_FOUND);
      }
      const er = erRes.rows[0];
      this.assertResultNotLocked(er.status);
      if (er.status !== 'calculated') {
        throw new HttpException(
          {
            title: 'Invalid Result Transition',
            code: 'INVALID_RESULT_STATUS_TRANSITION',
            message: `Result must be in 'calculated' status before sending for approval (current: '${er.status}')`,
          },
          HttpStatus.BAD_REQUEST
        );
      }

      let defRes = await query(`SELECT id FROM workflow_definition WHERE entity = 'exam_result' ORDER BY id ASC LIMIT 1`);
      if (defRes.rows.length === 0) {
        defRes = await query(
          `INSERT INTO workflow_definition (entity, name, steps)
           VALUES ('exam_result', 'COE Result Approval Workflow', '[{"seq":1,"role_code":"coe"}]'::jsonb)
           RETURNING id`
        );
      }
      const wfIns = await query(
        `INSERT INTO workflow_instance (definition_id, entity_id, current_step, status)
         VALUES ($1, $2, 1, 'pending')
         RETURNING id`,
        [defRes.rows[0].id, Number(id)]
      );

      const upd = await query(
        `UPDATE exam_result
         SET status = 'pending_approval', workflow_instance_id = $1
         WHERE id = $2
         RETURNING id::text, status, workflow_instance_id::text`,
        [wfIns.rows[0].id, Number(id)]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.exam_result', id, 'SEND_FOR_APPROVAL', null);
      return upd.rows[0];
    });
  }

  async decideResultApproval(id: string, dto: DecideResultApprovalDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const erRes = await query(`SELECT * FROM exam_result WHERE id = $1`, [Number(id)]);
      if (erRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'EXAM_RESULT_NOT_FOUND', message: 'Result not found' }, HttpStatus.NOT_FOUND);
      }
      const er = erRes.rows[0];
      this.assertResultNotLocked(er.status);
      if (er.status !== 'pending_approval') {
        throw new HttpException(
          {
            title: 'Invalid Result Transition',
            code: 'INVALID_RESULT_STATUS_TRANSITION',
            message: `Result must be in 'pending_approval' status to approve/reject (current: '${er.status}')`,
          },
          HttpStatus.BAD_REQUEST
        );
      }

      if (er.workflow_instance_id && user?.userId) {
        await query(
          `INSERT INTO workflow_action (instance_id, step, actor_id, decision, remark)
           VALUES ($1, 1, $2, $3, $4)`,
          [er.workflow_instance_id, Number(user.userId), dto.decision, dto.remark || null]
        );
        await query(`UPDATE workflow_instance SET status = $1 WHERE id = $2`, [
          dto.decision === 'approved' ? 'approved' : 'rejected',
          er.workflow_instance_id,
        ]);
      }

      const nextStatus = dto.decision === 'approved' ? 'approved' : 'calculated';
      const upd = await query(
        `UPDATE exam_result SET status = $1 WHERE id = $2 RETURNING id::text, status`,
        [nextStatus, Number(id)]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.exam_result', id, `APPROVAL_${dto.decision.toUpperCase()}`, dto);
      return upd.rows[0];
    });
  }

  async publishOrUnpublishResult(id: string, publish: boolean, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const erRes = await query(`SELECT * FROM exam_result WHERE id = $1`, [Number(id)]);
      if (erRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'EXAM_RESULT_NOT_FOUND', message: 'Result not found' }, HttpStatus.NOT_FOUND);
      }
      const er = erRes.rows[0];
      this.assertResultNotLocked(er.status);

      if (publish && er.status !== 'approved') {
        throw new HttpException(
          {
            title: 'Invalid Result Transition',
            code: 'INVALID_RESULT_STATUS_TRANSITION',
            message: `Result must be 'approved' before publishing (current: '${er.status}')`,
          },
          HttpStatus.BAD_REQUEST
        );
      }
      if (!publish && er.status !== 'published') {
        throw new HttpException(
          {
            title: 'Invalid Result Transition',
            code: 'INVALID_RESULT_STATUS_TRANSITION',
            message: `Result must be 'published' to unpublish (current: '${er.status}')`,
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const nextStatus = publish ? 'published' : 'approved';
      const upd = await query(
        `UPDATE exam_result
         SET status = $1,
             published_at = CASE WHEN $2 THEN now() ELSE NULL END
         WHERE id = $3
         RETURNING id::text, status, published_at, website_slug`,
        [nextStatus, publish, Number(id)]
      );
      await query(
        `UPDATE term_result SET published_at = CASE WHEN $1 THEN now() ELSE NULL END WHERE exam_result_id = $2`,
        [publish, Number(id)]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.exam_result', id, publish ? 'PUBLISH' : 'UNPUBLISH', null);
      return upd.rows[0];
    });
  }

  async lockOrUnlockResult(id: string, lock: boolean, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const erRes = await query(`SELECT * FROM exam_result WHERE id = $1`, [Number(id)]);
      if (erRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'EXAM_RESULT_NOT_FOUND', message: 'Result not found' }, HttpStatus.NOT_FOUND);
      }
      const er = erRes.rows[0];

      if (lock && er.status !== 'published') {
        throw new HttpException(
          {
            title: 'Invalid Result Transition',
            code: 'INVALID_RESULT_STATUS_TRANSITION',
            message: `Result must be 'published' before locking (current: '${er.status}')`,
          },
          HttpStatus.BAD_REQUEST
        );
      }
      if (!lock && er.status !== 'locked') {
        throw new HttpException(
          {
            title: 'Invalid Result Transition',
            code: 'INVALID_RESULT_STATUS_TRANSITION',
            message: `Result is not currently locked`,
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const nextStatus = lock ? 'locked' : 'published';
      const upd = await query(
        `UPDATE exam_result SET status = $1 WHERE id = $2 RETURNING id::text, status`,
        [nextStatus, Number(id)]
      );
      await query(
        `UPDATE course_result SET locked_at = CASE WHEN $1 THEN now() ELSE NULL END WHERE exam_result_id = $2`,
        [lock, Number(id)]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.exam_result', id, lock ? 'LOCK' : 'UNLOCK', null);
      return upd.rows[0];
    });
  }

  async clearExamResult(id: string, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const erRes = await query(`SELECT status FROM exam_result WHERE id = $1`, [Number(id)]);
      if (erRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'EXAM_RESULT_NOT_FOUND', message: 'Result not found' }, HttpStatus.NOT_FOUND);
      }
      this.assertResultNotLocked(erRes.rows[0].status);

      await query(`DELETE FROM grace_award WHERE course_result_id IN (SELECT id FROM course_result WHERE exam_result_id = $1)`, [
        Number(id),
      ]);
      await query(`DELETE FROM course_result WHERE exam_result_id = $1`, [Number(id)]);
      await query(`DELETE FROM term_result WHERE exam_result_id = $1`, [Number(id)]);
      await query(`UPDATE exam_result SET status = 'draft', published_at = NULL WHERE id = $1`, [Number(id)]);
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.exam_result', id, 'CLEAR_RESULT', null);
      return { cleared: true, id, status: 'draft' };
    });
  }

  getResultGradeImportTemplateCsv(): string {
    return toCsv(
      ['prn', 'course_code', 'internal_marks', 'external_marks', 'grade', 'grade_points', 'result'],
      [
        {
          prn: 'PRN000001',
          course_code: 'CS101',
          internal_marks: '36.00',
          external_marks: '52.00',
          grade: 'A+',
          grade_points: '9.00',
          result: 'pass',
        },
      ]
    );
  }

  async importResultGradesCsv(resultId: string, dto: AutonomousExamImportCsvDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const erRes = await query(`SELECT * FROM exam_result WHERE id = $1`, [Number(resultId)]);
      if (erRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'EXAM_RESULT_NOT_FOUND', message: 'Result not found' }, HttpStatus.NOT_FOUND);
      }
      this.assertResultNotLocked(erRes.rows[0].status);

      const rows = parseCsvRows(dto.csv);
      const errors: Array<{ row: number; error: string }> = [];
      let okRows = 0;

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i]!;
        const rowNo = i + 2;
        const studRes = await query(
          `SELECT id FROM student WHERE LOWER(COALESCE(prn,'')) = $1 OR LOWER(admission_no) = $1 LIMIT 1`,
          [(r.prn || '').trim().toLowerCase()]
        );
        if (studRes.rows.length === 0) {
          errors.push({ row: rowNo, error: `Unknown student PRN '${r.prn || ''}'` });
          continue;
        }
        const offRes = await query(
          `SELECT co.id, co.term_id FROM course_offering co JOIN course c ON c.id = co.course_id WHERE LOWER(c.code) = $1 ORDER BY co.id DESC LIMIT 1`,
          [(r.course_code || '').trim().toLowerCase()]
        );
        if (offRes.rows.length === 0) {
          errors.push({ row: rowNo, error: `Unknown course offering for '${r.course_code || ''}'` });
          continue;
        }

        const regRes = await query(
          `INSERT INTO course_registration (student_id, offering_id, attempt_type)
           VALUES ($1, $2, 'regular')
           ON CONFLICT (student_id, offering_id) DO UPDATE SET student_id = EXCLUDED.student_id
           RETURNING id`,
          [studRes.rows[0].id, offRes.rows[0].id]
        );
        const im = Number(r.internal_marks || 0);
        const em = Number(r.external_marks || 0);
        await query(
          `INSERT INTO course_result (registration_id, internal_marks, external_marks, total_marks, grade, grade_points, result, exam_result_id)
           VALUES ($1, $2::numeric(6,2), $3::numeric(6,2), $4::numeric(6,2), $5, $6::numeric(4,2), $7, $8)
           ON CONFLICT (registration_id)
           DO UPDATE SET
             internal_marks = EXCLUDED.internal_marks,
             external_marks = EXCLUDED.external_marks,
             total_marks = EXCLUDED.total_marks,
             grade = EXCLUDED.grade,
             grade_points = EXCLUDED.grade_points,
             result = EXCLUDED.result,
             exam_result_id = EXCLUDED.exam_result_id`,
          [
            regRes.rows[0].id,
            im,
            em,
            im + em,
            r.grade || 'P',
            Number(r.grade_points || 5),
            r.result || 'pass',
            Number(resultId),
          ]
        );
        okRows++;
      }

      const jobRes = await query(
        `INSERT INTO import_job (module_code, entity, mode, status, total_rows, ok_rows, error_rows, errors, created_by, finished_at)
         VALUES ('autonomous_exam', 'course_result', 'upsert', $1, $2, $3, $4, $5::jsonb, $6, now())
         RETURNING id::text`,
        [
          errors.length > 0 && okRows === 0 ? 'failed' : 'done',
          rows.length,
          okRows,
          errors.length,
          JSON.stringify(errors),
          user?.userId ? Number(user.userId) : null,
        ]
      );

      return {
        import_job_id: jobRes.rows[0].id,
        total_rows: rows.length,
        ok_rows: okRows,
        error_rows: errors.length,
        errors,
      };
    });
  }

  async exportExamResultStudentsCsv(resultId: string): Promise<string> {
    const det = await this.getExamResultDetail(resultId);
    return toCsv(
      [
        'prn',
        'admission_no',
        'student_name',
        'course_code',
        'course_title',
        'internal_marks',
        'external_marks',
        'total_marks',
        'grace_marks',
        'effective_marks',
        'grade',
        'grade_points',
        'pass_fail_label',
      ],
      det.course_results
    );
  }

  /**
   * Public Result Website Link & Simplified Student Result Access Using PRN & DOB Authentication
   */
  async getPublicResultInfo(slug: string) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT er.id::text, er.title, er.published_at, er.website_slug,
                es.title AS exam_session_title,
                (SELECT name FROM institution LIMIT 1) AS institution_name
         FROM exam_result er
         JOIN exam_session es ON es.id = er.exam_session_id
         WHERE er.website_slug = $1 AND er.status IN ('published', 'locked') AND er.is_active = true`,
        [slug.trim()]
      );
      if (res.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'PUBLIC_RESULT_NOT_FOUND', message: 'Published result link not found' }, HttpStatus.NOT_FOUND);
      }
      return {
        ...res.rows[0],
        published_at_ddmmyyyy: formatDdMmYyyy(res.rows[0].published_at),
      };
    });
  }

  async lookupPublicStudentResult(slug: string, dto: PublicResultLookupDto) {
    return this.tenantDb.execute(async ({ query }) => {
      const erRes = await query(
        `SELECT id, title, published_at FROM exam_result
         WHERE website_slug = $1 AND status IN ('published', 'locked') AND is_active = true`,
        [slug.trim()]
      );
      if (erRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'PUBLIC_RESULT_NOT_FOUND', message: 'Published result not found' }, HttpStatus.NOT_FOUND);
      }
      const er = erRes.rows[0];

      const key = dto.prn.trim().toLowerCase();
      const sRes = await query(
        `SELECT s.id, s.admission_no, s.prn, s.enrollment_no, p.date_of_birth::text AS dob,
                TRIM(COALESCE(p.first_name,'') || ' ' || COALESCE(p.last_name,'')) AS student_name
         FROM student s
         JOIN person p ON p.id = s.person_id
         WHERE LOWER(COALESCE(s.prn,'')) = $1
            OR LOWER(s.admission_no) = $1
            OR LOWER(COALESCE(s.enrollment_no,'')) = $1
         LIMIT 1`,
        [key]
      );
      if (sRes.rows.length === 0) {
        throw new HttpException({ title: 'Student Not Found', code: 'STUDENT_RESULT_NOT_FOUND', message: 'No student matched PRN / Admission No' }, HttpStatus.NOT_FOUND);
      }
      const student = sRes.rows[0];

      const settings = await this.settingsService.getGeneralSettingsInTx(query);
      if (settings.prn_dob_public_result_auth && student.dob && dto.dob) {
        const normInput = normalizeDobToIso(dto.dob);
        if (normInput !== student.dob) {
          throw new HttpException(
            { title: 'Authentication Failed', code: 'INVALID_PRN_DOB', message: 'PRN and Date of Birth do not match' },
            HttpStatus.UNAUTHORIZED
          );
        }
      }

      const coursesRes = await query(
        `SELECT c.code AS course_code, c.title AS course_title, c.credits::text,
                cr.internal_marks::text, cr.external_marks::text, cr.total_marks::text,
                COALESCE((SELECT SUM(ga.marks) FROM grace_award ga WHERE ga.course_result_id = cr.id), 0)::text AS grace_marks,
                cr.grade, cr.grade_points::text, cr.result
         FROM course_result cr
         JOIN course_registration reg ON reg.id = cr.registration_id
         JOIN course_offering co ON co.id = reg.offering_id
         JOIN course c ON c.id = co.course_id
         WHERE cr.exam_result_id = $1 AND reg.student_id = $2
         ORDER BY c.code ASC`,
        [er.id, student.id]
      );

      const termRes = await query(
        `SELECT sgpa::text, cgpa::text, credits_earned::text
         FROM term_result WHERE exam_result_id = $1 AND student_id = $2 LIMIT 1`,
        [er.id, student.id]
      );

      return {
        result_title: er.title,
        published_at_ddmmyyyy: formatDdMmYyyy(er.published_at),
        student: {
          student_name: student.student_name,
          prn: student.prn,
          admission_no: student.admission_no,
        },
        courses: coursesRes.rows,
        summary: termRes.rows[0] || { sgpa: '0.00', cgpa: '0.00', credits_earned: '0.0' },
      };
    });
  }

  // =========================================================================
  // 3. RE-EVALUATION & BACKLOG GRIEVANCE REQUESTS
  // =========================================================================

  async listRevaluationRequests(q: Record<string, any>) {
    return this.tenantDb.execute(async ({ query }) => {
      const params: any[] = [];
      const clauses = ['1=1'];
      if (q.status && q.status !== 'all') {
        params.push(String(q.status));
        clauses.push(`rr.status = $${params.length}`);
      }
      if (q.kind && q.kind !== 'all') {
        params.push(String(q.kind));
        clauses.push(`rr.kind = $${params.length}`);
      }

      const res = await query(
        `SELECT rr.id::text, rr.attempt_id::text, rr.kind, rr.reason, rr.status,
                rr.old_marks::text, rr.new_marks::text, rr.revised_marks::text,
                rr.re_evaluator_id::text,
                TRIM(COALESCE(mp.first_name,'') || ' ' || COALESCE(mp.last_name,'')) AS re_evaluator_name,
                rr.linked_result_id::text, er.title AS linked_result_title,
                rr.gateway_order_id::text,
                s.id::text AS student_id, s.admission_no, s.prn,
                TRIM(COALESCE(sp.first_name,'') || ' ' || COALESCE(sp.last_name,'')) AS student_name,
                sp.email AS student_email,
                c.code AS course_code, c.title AS course_title, e.name AS exam_name
         FROM revaluation_request rr
         JOIN exam_attempt ea ON ea.id = rr.attempt_id
         JOIN student s ON s.id = ea.student_id
         JOIN person sp ON sp.id = s.person_id
         JOIN exam_paper ep ON ep.id = ea.paper_id
         JOIN exam e ON e.id = ep.exam_id
         LEFT JOIN course_offering co ON co.id = ep.offering_id
         LEFT JOIN course c ON c.id = co.course_id
         LEFT JOIN exam_moderator em ON em.id = rr.re_evaluator_id
         LEFT JOIN person mp ON mp.id = em.person_id
         LEFT JOIN exam_result er ON er.id = rr.linked_result_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY rr.id DESC`,
        params
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async createRevaluationRequest(dto: CreateRevaluationRequestDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const attRes = await query(`SELECT id, total_marks FROM exam_attempt WHERE id = $1`, [Number(dto.attempt_id)]);
      if (attRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'ATTEMPT_NOT_FOUND', message: 'Exam attempt not found' }, HttpStatus.NOT_FOUND);
      }

      let gwOrderId: number | null = null;
      const feeHeadRes = await query(
        `SELECT amount FROM exam_fee_head WHERE kind = 'revaluation' AND is_active = true ORDER BY id ASC LIMIT 1`
      );
      const rzpRes = await query(
        `SELECT id FROM integration_account WHERE kind = 'payment' AND LOWER(provider) = 'razorpay' AND is_active = true LIMIT 1`
      );
      if (feeHeadRes.rows[0] && rzpRes.rows[0]) {
        const ordIns = await query(
          `INSERT INTO gateway_order (account_id, amount, provider_order_id, status)
           VALUES ($1, $2::numeric(12,2), $3, 'created')
           RETURNING id`,
          [rzpRes.rows[0].id, feeHeadRes.rows[0].amount, `order_rev_${crypto.randomBytes(8).toString('hex')}`]
        );
        gwOrderId = Number(ordIns.rows[0].id);
      }

      const ins = await query(
        `INSERT INTO revaluation_request (
           attempt_id, kind, reason, status, old_marks, new_marks, re_evaluator_id, gateway_order_id
         )
         VALUES ($1, $2, $3, 'pending', $4::numeric(6,2), $5::numeric(6,2), $6, $7)
         RETURNING id::text, attempt_id::text, kind, reason, status, old_marks::text, new_marks::text, re_evaluator_id::text, gateway_order_id::text`,
        [
          Number(dto.attempt_id),
          dto.kind || 'revaluation',
          dto.reason || null,
          attRes.rows[0].total_marks ?? 0,
          dto.new_marks !== undefined && dto.new_marks !== null ? Number(dto.new_marks) : null,
          dto.re_evaluator_id ? Number(dto.re_evaluator_id) : null,
          gwOrderId,
        ]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.revaluation_request', ins.rows[0].id, 'CREATE', dto);
      return ins.rows[0];
    });
  }

  async updateRevaluationRequest(id: string, dto: UpdateRevaluationRequestDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const curRes = await query(
        `SELECT rr.*, ea.student_id, sp.id AS person_id, sp.email,
                TRIM(COALESCE(sp.first_name,'') || ' ' || COALESCE(sp.last_name,'')) AS student_name
         FROM revaluation_request rr
         JOIN exam_attempt ea ON ea.id = rr.attempt_id
         JOIN student s ON s.id = ea.student_id
         JOIN person sp ON sp.id = s.person_id
         WHERE rr.id = $1`,
        [Number(id)]
      );
      if (curRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'REVALUATION_NOT_FOUND', message: 'Re-evaluation request not found' }, HttpStatus.NOT_FOUND);
      }
      const cur = curRes.rows[0];
      const newMarks = dto.new_marks !== undefined ? (dto.new_marks !== null ? Number(dto.new_marks) : null) : cur.new_marks;
      const revMarks =
        dto.revised_marks !== undefined ? (dto.revised_marks !== null ? Number(dto.revised_marks) : null) : newMarks ?? cur.revised_marks;

      const upd = await query(
        `UPDATE revaluation_request
         SET re_evaluator_id = $1,
             new_marks = $2::numeric(6,2),
             revised_marks = $3::numeric(6,2),
             status = $4,
             linked_result_id = $5
         WHERE id = $6
         RETURNING id::text, attempt_id::text, kind, status, old_marks::text, new_marks::text, revised_marks::text, re_evaluator_id::text, linked_result_id::text`,
        [
          dto.re_evaluator_id !== undefined ? (dto.re_evaluator_id ? Number(dto.re_evaluator_id) : null) : cur.re_evaluator_id,
          newMarks,
          revMarks,
          dto.status || (newMarks !== null ? 'reviewed' : cur.status),
          dto.linked_result_id !== undefined ? (dto.linked_result_id ? Number(dto.linked_result_id) : null) : cur.linked_result_id,
          Number(id),
        ]
      );

      if (revMarks !== null && ['recheck_confirmed', 'changed', 'approved', 'approved_pass'].includes(upd.rows[0].status)) {
        await query(`UPDATE exam_attempt SET total_marks = $1::numeric(6,2) WHERE id = $2`, [revMarks, cur.attempt_id]);
      }

      if (dto.notify_email && cur.email) {
        await query(
          `INSERT INTO message (channel, to_person_id, to_address, body, status, provider_ref, credits_used, sent_at)
           VALUES ('email', $1, $2, $3, 'sent', 'resend', 1, now())`,
          [
            cur.person_id,
            cur.email,
            `<p>Dear ${cur.student_name}, your re-evaluation / grievance request #${id} status is now <strong>${upd.rows[0].status}</strong> (Revised marks: ${revMarks ?? cur.old_marks}).</p>`,
          ]
        );
      }

      await writeAuditInTx(query, user?.userId, 'autonomous_exam.revaluation_request', id, 'UPDATE', dto);
      return upd.rows[0];
    });
  }

  async bulkRevaluationAction(dto: BulkRevaluationActionDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const ids = dto.request_ids.map((x) => Number(x));
      if (ids.length === 0) return { updated: 0 };

      if (dto.action === 'confirm') {
        await query(
          `UPDATE revaluation_request
           SET status = 'recheck_confirmed', revised_marks = COALESCE(new_marks, old_marks)
           WHERE id = ANY($1::bigint[])`,
          [ids]
        );
        await query(
          `UPDATE exam_attempt ea
           SET total_marks = COALESCE(rr.revised_marks, rr.new_marks, ea.total_marks)
           FROM revaluation_request rr
           WHERE rr.attempt_id = ea.id AND rr.id = ANY($1::bigint[])`,
          [ids]
        );
      } else if (dto.action === 'link_result' && dto.linked_result_id) {
        await query(`UPDATE revaluation_request SET linked_result_id = $1 WHERE id = ANY($2::bigint[])`, [
          Number(dto.linked_result_id),
          ids,
        ]);
      } else if (dto.action === 'reject') {
        await query(`UPDATE revaluation_request SET status = 'rejected' WHERE id = ANY($1::bigint[])`, [ids]);
      } else if (dto.action === 'reset') {
        await query(`UPDATE revaluation_request SET status = 'pending', new_marks = NULL, revised_marks = NULL WHERE id = ANY($1::bigint[])`, [
          ids,
        ]);
      } else if (dto.action === 'approve_pass') {
        await query(`UPDATE revaluation_request SET status = 'approved_pass' WHERE id = ANY($1::bigint[])`, [ids]);
      } else if (dto.action === 'recalculate' && dto.linked_result_id) {
        await this.calculateExamResult(String(dto.linked_result_id), {}, user);
      }

      await writeAuditInTx(query, user?.userId, 'autonomous_exam.revaluation_request', null, `BULK_${dto.action.toUpperCase()}`, dto);
      return { updated: ids.length, action: dto.action };
    });
  }

  // =========================================================================
  // 4. RESULT LEDGERS, GRADE CARDS & TRANSCRIPTS
  // =========================================================================

  async listResultLedgers() {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(`SELECT id::text, title, columns, is_active FROM result_ledger ORDER BY id DESC`);
      const srcRes = await query(
        `SELECT rls.ledger_id::text, rls.exam_result_id::text, er.title AS result_title,
                rls.consider_backlog, rls.only_these_students
         FROM result_ledger_source rls
         JOIN exam_result er ON er.id = rls.exam_result_id`
      );
      return {
        data: res.rows.map((l: any) => ({
          ...l,
          sources: srcRes.rows.filter((s: any) => s.ledger_id === l.id),
        })),
        total: res.rows.length,
      };
    });
  }

  async upsertResultLedger(id: string | null, dto: UpsertResultLedgerDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      let ledger: any;
      if (id) {
        const upd = await query(
          `UPDATE result_ledger
           SET title = $1, columns = COALESCE($2::jsonb, columns), is_active = COALESCE($3, is_active)
           WHERE id = $4
           RETURNING id::text, title, columns, is_active`,
          [dto.title.trim(), dto.columns ? JSON.stringify(dto.columns) : null, dto.is_active ?? null, Number(id)]
        );
        if (upd.rows.length === 0) {
          throw new HttpException({ title: 'Not Found', code: 'LEDGER_NOT_FOUND', message: 'Result ledger not found' }, HttpStatus.NOT_FOUND);
        }
        ledger = upd.rows[0];
      } else {
        const ins = await query(
          `INSERT INTO result_ledger (title, columns, is_active)
           VALUES ($1, $2::jsonb, $3)
           RETURNING id::text, title, columns, is_active`,
          [dto.title.trim(), JSON.stringify(dto.columns || []), dto.is_active !== false]
        );
        ledger = ins.rows[0];
      }

      if (Array.isArray(dto.sources)) {
        await query(`DELETE FROM result_ledger_source WHERE ledger_id = $1`, [Number(ledger.id)]);
        for (const s of dto.sources) {
          await query(
            `INSERT INTO result_ledger_source (ledger_id, exam_result_id, consider_backlog, only_these_students)
             VALUES ($1, $2, $3, $4)`,
            [Number(ledger.id), Number(s.exam_result_id), s.consider_backlog === true, s.only_these_students === true]
          );
        }
      }

      await writeAuditInTx(query, user?.userId, 'autonomous_exam.result_ledger', ledger.id, id ? 'UPDATE' : 'CREATE', dto);
      return ledger;
    });
  }

  async viewResultLedger(ledgerId: string, q: Record<string, any>) {
    return this.tenantDb.execute(async ({ query }) => {
      const lRes = await query(`SELECT * FROM result_ledger WHERE id = $1`, [Number(ledgerId)]);
      if (lRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'LEDGER_NOT_FOUND', message: 'Result ledger not found' }, HttpStatus.NOT_FOUND);
      }
      const ledger = lRes.rows[0];
      const hideFailedSgpa = String(q.hide_failed_sgpa) === 'true';
      const layoutView = q.layout === 'vertical' ? 'vertical' : 'horizontal';

      const srcRes = await query(`SELECT exam_result_id FROM result_ledger_source WHERE ledger_id = $1`, [Number(ledgerId)]);
      const resultIds = srcRes.rows.map((r: any) => Number(r.exam_result_id));

      const rowsRes =
        resultIds.length > 0
          ? await query(
              `SELECT s.id::text AS student_id, s.prn, s.admission_no,
                      TRIM(COALESCE(p.first_name,'') || ' ' || COALESCE(p.last_name,'')) AS student_name,
                      c.code AS course_code, c.title AS course_title,
                      cr.total_marks::text, cr.grade, cr.grade_points::text, cr.result,
                      tr.sgpa::text, tr.cgpa::text, tr.credits_earned::text
               FROM course_result cr
               JOIN course_registration reg ON reg.id = cr.registration_id
               JOIN student s ON s.id = reg.student_id
               JOIN person p ON p.id = s.person_id
               JOIN course_offering co ON co.id = reg.offering_id
               JOIN course c ON c.id = co.course_id
               LEFT JOIN term_result tr ON tr.student_id = s.id AND tr.term_id = co.term_id
               WHERE cr.exam_result_id = ANY($1::bigint[])
               ORDER BY COALESCE(s.serial_no, 999999) ASC, c.code ASC`,
              [resultIds]
            )
          : { rows: [] };

      const byStudent = new Map<string, any>();
      for (const r of rowsRes.rows) {
        const cur = byStudent.get(r.student_id) || {
          student_id: r.student_id,
          prn: r.prn,
          admission_no: r.admission_no,
          student_name: r.student_name,
          courses: [],
          has_failed: false,
          sgpa: r.sgpa || '0.00',
          cgpa: r.cgpa || '0.00',
          credits_earned: r.credits_earned || '0.0',
        };
        if (r.result === 'fail') cur.has_failed = true;
        cur.courses.push({
          course_code: r.course_code,
          course_title: r.course_title,
          total_marks: r.total_marks,
          grade: r.grade,
          grade_points: r.grade_points,
          result: r.result,
        });
        byStudent.set(r.student_id, cur);
      }

      const students = Array.from(byStudent.values()).map((st) => ({
        ...st,
        overall_result: st.has_failed ? 'FAIL / ATKT' : 'PASS',
        sgpa: hideFailedSgpa && st.has_failed ? '--' : st.sgpa,
        cgpa: hideFailedSgpa && st.has_failed ? '--' : st.cgpa,
      }));

      return {
        id: String(ledger.id),
        title: ledger.title,
        columns: ledger.columns,
        layout: layoutView,
        hide_failed_sgpa: hideFailedSgpa,
        analysis: {
          total_students: students.length,
          passed_students: students.filter((s) => !s.has_failed).length,
          failed_students: students.filter((s) => s.has_failed).length,
        },
        students,
      };
    });
  }

  async exportResultLedgerCsv(ledgerId: string, q: Record<string, any>): Promise<string> {
    const view = await this.viewResultLedger(ledgerId, q);
    const flat = view.students.map((s: any) => ({
      prn: s.prn,
      admission_no: s.admission_no,
      student_name: s.student_name,
      courses_summary: s.courses.map((c: any) => `${c.course_code}:${c.grade}`).join(' | '),
      sgpa: s.sgpa,
      cgpa: s.cgpa,
      overall_result: s.overall_result,
    }));
    return toCsv(['prn', 'admission_no', 'student_name', 'courses_summary', 'sgpa', 'cgpa', 'overall_result'], flat);
  }

  async listGradeCards(q: Record<string, any>) {
    return this.tenantDb.execute(async ({ query }) => {
      const structures = await query(
        `SELECT gcs.id::text, gcs.academic_year_id::text, ay.label AS academic_year_label,
                gcs.program_id::text, p.code AS program_code, p.name AS program_name,
                gcs.template_id::text, dt.name AS template_name, gcs.config
         FROM grade_card_structure gcs
         JOIN academic_year ay ON ay.id = gcs.academic_year_id
         LEFT JOIN program p ON p.id = gcs.program_id
         JOIN document_template dt ON dt.id = gcs.template_id
         ORDER BY gcs.id DESC`
      );

      const sortCol =
        q.sort_by === 'prn' ? 's.prn' : q.sort_by === 'student_name' ? 'p.first_name' : 'gci.serial_no';
      const sortDir = String(q.sort_dir || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';

      const issues = await query(
        `SELECT gci.id::text, gci.structure_id::text, gci.student_id::text,
                s.prn, s.admission_no,
                TRIM(COALESCE(p.first_name,'') || ' ' || COALESCE(p.last_name,'')) AS student_name,
                gci.exam_result_id::text, er.title AS result_title,
                gci.serial_no, gci.remark_ids, gci.file_id::text, gci.issued_on::text
         FROM grade_card_issue gci
         JOIN student s ON s.id = gci.student_id
         JOIN person p ON p.id = s.person_id
         LEFT JOIN exam_result er ON er.id = gci.exam_result_id
         ORDER BY ${sortCol} ${sortDir}`
      );

      return {
        structures: structures.rows,
        issues: issues.rows.map((i: any) => ({
          ...i,
          issued_on_ddmmyyyy: formatDdMmYyyy(i.issued_on),
        })),
      };
    });
  }

  async upsertGradeCardStructure(id: string | null, dto: UpsertGradeCardStructureDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      if (id) {
        const upd = await query(
          `UPDATE grade_card_structure
           SET academic_year_id = $1, program_id = $2, template_id = $3, config = $4::jsonb
           WHERE id = $5
           RETURNING id::text, academic_year_id::text, program_id::text, template_id::text, config`,
          [
            Number(dto.academic_year_id),
            dto.program_id ? Number(dto.program_id) : null,
            Number(dto.template_id),
            JSON.stringify(dto.config || {}),
            Number(id),
          ]
        );
        if (upd.rows.length === 0) {
          throw new HttpException({ title: 'Not Found', code: 'GRADE_CARD_STRUCTURE_NOT_FOUND', message: 'Grade card structure not found' }, HttpStatus.NOT_FOUND);
        }
        return upd.rows[0];
      }
      const ins = await query(
        `INSERT INTO grade_card_structure (academic_year_id, program_id, template_id, config)
         VALUES ($1, $2, $3, $4::jsonb)
         RETURNING id::text, academic_year_id::text, program_id::text, template_id::text, config`,
        [
          Number(dto.academic_year_id),
          dto.program_id ? Number(dto.program_id) : null,
          Number(dto.template_id),
          JSON.stringify(dto.config || {}),
        ]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.grade_card_structure', ins.rows[0].id, 'CREATE', dto);
      return ins.rows[0];
    });
  }

  async deleteGradeCardStructure(id: string) {
    return this.tenantDb.execute(async ({ query }) => {
      await query(`DELETE FROM grade_card_issue WHERE structure_id = $1`, [Number(id)]);
      const del = await query(`DELETE FROM grade_card_structure WHERE id = $1 RETURNING id::text`, [Number(id)]);
      if (del.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'GRADE_CARD_STRUCTURE_NOT_FOUND', message: 'Grade card structure not found' }, HttpStatus.NOT_FOUND);
      }
      return { deleted: true, id };
    });
  }

  async issueGradeCards(dto: IssueGradeCardsDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      let studentIds = (dto.student_ids || []).map((s) => Number(s));
      if (studentIds.length === 0 && dto.exam_result_id) {
        const sRes = await query(`SELECT DISTINCT student_id FROM term_result WHERE exam_result_id = $1`, [
          Number(dto.exam_result_id),
        ]);
        studentIds = sRes.rows.map((r: any) => Number(r.student_id));
      }
      if (studentIds.length === 0) {
        const fallback = await query(`SELECT id FROM student WHERE status = 'active' ORDER BY id ASC LIMIT 20`);
        studentIds = fallback.rows.map((r: any) => Number(r.id));
      }

      const remarkIds = (dto.remark_ids || []).map((r) => Number(r));
      const issued: any[] = [];
      for (const sid of studentIds) {
        const serialNo = await nextSeriesNumberInTx(query, 'certificate', 'GC-');
        const ins = await query(
          `INSERT INTO grade_card_issue (structure_id, student_id, exam_result_id, serial_no, remark_ids, issued_on)
           VALUES ($1, $2, $3, $4, $5::bigint[], CURRENT_DATE)
           RETURNING id::text, structure_id::text, student_id::text, exam_result_id::text, serial_no, remark_ids, issued_on::text`,
          [
            Number(dto.structure_id),
            sid,
            dto.exam_result_id ? Number(dto.exam_result_id) : null,
            serialNo,
            remarkIds,
          ]
        );
        issued.push(ins.rows[0]);
      }

      await writeAuditInTx(query, user?.userId, 'autonomous_exam.grade_card_issue', dto.structure_id, 'ISSUE_GRADE_CARDS', {
        issued_count: issued.length,
      });
      return { issued_count: issued.length, issues: issued };
    });
  }

  async listTranscriptRequests() {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT tr.id::text, tr.student_id::text, s.prn, s.admission_no,
                TRIM(COALESCE(p.first_name,'') || ' ' || COALESCE(p.last_name,'')) AS student_name,
                tr.kind, tr.copies, tr.fee_invoice_id::text, tr.workflow_instance_id::text,
                tr.file_id::text, tr.status
         FROM transcript_request tr
         JOIN student s ON s.id = tr.student_id
         JOIN person p ON p.id = s.person_id
         ORDER BY tr.id DESC`
      );
      return { data: res.rows, total: res.rows.length };
    });
  }

  async createTranscriptRequest(dto: CreateTranscriptRequestDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      let studentId = dto.student_id ? Number(dto.student_id) : null;
      if (!studentId && user?.userId) {
        const sRes = await query(`SELECT s.id FROM student s JOIN app_user u ON u.person_id = s.person_id WHERE u.id = $1`, [
          Number(user.userId),
        ]);
        studentId = sRes.rows[0]?.id || null;
      }
      if (!studentId) {
        throw new HttpException({ title: 'Student Required', code: 'STUDENT_REQUIRED', message: 'student_id is required' }, HttpStatus.BAD_REQUEST);
      }

      let defRes = await query(`SELECT id FROM workflow_definition WHERE entity = 'transcript_request' ORDER BY id ASC LIMIT 1`);
      if (defRes.rows.length === 0) {
        defRes = await query(
          `INSERT INTO workflow_definition (entity, name, steps)
           VALUES ('transcript_request', 'Transcript Approval Workflow', '[{"seq":1,"role_code":"coe"}]'::jsonb)
           RETURNING id`
        );
      }

      const ins = await query(
        `INSERT INTO transcript_request (student_id, kind, copies, status)
         VALUES ($1, $2, $3, 'requested')
         RETURNING id::text, student_id::text, kind, copies, status`,
        [studentId, dto.kind, dto.copies ?? 1]
      );
      const wfIns = await query(
        `INSERT INTO workflow_instance (definition_id, entity_id, current_step, status)
         VALUES ($1, $2, 1, 'pending')
         RETURNING id`,
        [defRes.rows[0].id, Number(ins.rows[0].id)]
      );
      await query(`UPDATE transcript_request SET workflow_instance_id = $1 WHERE id = $2`, [
        wfIns.rows[0].id,
        Number(ins.rows[0].id),
      ]);

      await writeAuditInTx(query, user?.userId, 'autonomous_exam.transcript_request', ins.rows[0].id, 'CREATE', dto);
      return { ...ins.rows[0], workflow_instance_id: String(wfIns.rows[0].id) };
    });
  }

  async decideTranscriptRequest(id: string, dto: DecideTranscriptRequestDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const trRes = await query(`SELECT * FROM transcript_request WHERE id = $1`, [Number(id)]);
      if (trRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'TRANSCRIPT_NOT_FOUND', message: 'Transcript request not found' }, HttpStatus.NOT_FOUND);
      }
      const tr = trRes.rows[0];

      if (tr.workflow_instance_id && user?.userId) {
        await query(
          `INSERT INTO workflow_action (instance_id, step, actor_id, decision, remark)
           VALUES ($1, 1, $2, $3, $4)`,
          [
            tr.workflow_instance_id,
            Number(user.userId),
            dto.decision === 'rejected' ? 'rejected' : 'approved',
            dto.remark || null,
          ]
        );
        await query(`UPDATE workflow_instance SET status = $1 WHERE id = $2`, [
          dto.decision === 'rejected' ? 'rejected' : 'approved',
          tr.workflow_instance_id,
        ]);
      }

      const upd = await query(
        `UPDATE transcript_request SET status = $1 WHERE id = $2 RETURNING id::text, student_id::text, kind, copies, status`,
        [dto.decision, Number(id)]
      );
      await writeAuditInTx(query, user?.userId, 'autonomous_exam.transcript_request', id, `DECIDE_${dto.decision.toUpperCase()}`, dto);
      return upd.rows[0];
    });
  }

  // =========================================================================
  // 5. REPORTS CATALOG (COE + IQAC), PRINT PDF WORKER & STUDENT DASHBOARD
  // =========================================================================

  async runAutonomousExamReport(reportCode: string, q: Record<string, any>) {
    return this.tenantDb.execute(async ({ query }) => {
      if (reportCode === 'remuneration') {
        const res = await query(
          `SELECT er.id::text, TRIM(COALESCE(p.first_name,'') || ' ' || COALESCE(p.last_name,'')) AS moderator_name,
                  em.is_external, em.organisation, e.name AS exam_name,
                  er.sheets_evaluated, er.rate::text, er.amount::text, er.paid_on::text
           FROM evaluation_remuneration er
           JOIN exam_moderator em ON em.id = er.moderator_id
           JOIN person p ON p.id = em.person_id
           JOIN exam e ON e.id = er.exam_id
           ORDER BY er.id DESC`
        );
        return { report_code: reportCode, title: 'Answer Sheet Evaluation Remuneration Report', rows: res.rows };
      }

      if (reportCode === 'malpractice') {
        const mp = await this.opsService.listMalpracticeCases(q);
        return { report_code: reportCode, title: 'Malpractice Register Report', rows: mp.data };
      }

      if (reportCode === 'detention_condonation') {
        const dc = await this.opsService.listDetentionRecords(q);
        return { report_code: reportCode, title: 'Detention & Condonation Report', rows: dc.data };
      }

      if (reportCode === 'topper' || reportCode === 'result_analysis') {
        const res = await query(
          `SELECT s.prn, s.admission_no, s.category, p.gender,
                  TRIM(COALESCE(p.first_name,'') || ' ' || COALESCE(p.last_name,'')) AS student_name,
                  prog.code AS branch_code, prog.name AS branch_name,
                  tr.sgpa::text, tr.cgpa::text, tr.credits_earned::text
           FROM term_result tr
           JOIN student s ON s.id = tr.student_id
           JOIN person p ON p.id = s.person_id
           LEFT JOIN student_enrollment se ON se.student_id = s.id
           LEFT JOIN section sec ON sec.id = se.section_id
           LEFT JOIN batch b ON b.id = sec.batch_id
           LEFT JOIN program prog ON prog.id = b.program_id
           ORDER BY tr.sgpa DESC NULLS LAST, tr.cgpa DESC NULLS LAST
           LIMIT 100`
        );
        return {
          report_code: reportCode,
          title:
            reportCode === 'topper'
              ? 'Topper Merit Report'
              : 'Result Analysis Report (Branch-wise, Category-wise, Gender-wise)',
          rows: res.rows,
        };
      }

      if (reportCode === 'iqac_assessment') {
        const res = await query(
          `SELECT es.title AS exam_session, a.title AS assessment_title, a.status,
                  (SELECT COUNT(*)::int FROM exam e WHERE e.assessment_id = a.id) AS exams_conducted,
                  (SELECT COUNT(*)::int FROM exam_result er WHERE er.assessment_id = a.id AND er.status IN ('published','locked')) AS results_published,
                  (SELECT ROUND(AVG(tr.sgpa), 2)::text FROM term_result tr JOIN exam_result er ON er.id = tr.exam_result_id WHERE er.assessment_id = a.id) AS mean_sgpa
           FROM assessment a
           JOIN exam_session es ON es.id = a.exam_session_id
           ORDER BY a.id DESC`
        );
        return { report_code: reportCode, title: 'IQAC Comprehensive Autonomous Assessment Report', rows: res.rows };
      }

      // Default: Assessment Exam Student Count / Internal-External / Eligibility / Evaluation Summary
      const res = await query(
        `SELECT e.id::text AS exam_id, e.name AS exam_name, a.title AS assessment_title,
                at.name AS assessment_type, c.code AS course_code, c.title AS course_title,
                ep.starts_at,
                (SELECT COUNT(*)::int FROM exam_attempt ea WHERE ea.paper_id = ep.id) AS student_count,
                (SELECT COUNT(*)::int FROM exam_attempt ea WHERE ea.paper_id = ep.id AND ea.status = 'absent') AS absent_count,
                (SELECT COUNT(*)::int FROM answer_booklet ab JOIN exam_attempt ea ON ea.id = ab.attempt_id WHERE ea.paper_id = ep.id AND ab.status IN ('marked','moderated','decoded')) AS evaluated_sheets
         FROM exam e
         JOIN assessment a ON a.id = e.assessment_id
         JOIN assessment_type at ON at.id = a.assessment_type_id
         LEFT JOIN course_offering co ON co.id = e.offering_id
         LEFT JOIN course c ON c.id = co.course_id
         LEFT JOIN exam_paper ep ON ep.exam_id = e.id
         ORDER BY e.id DESC`
      );
      return { report_code: reportCode, title: 'Autonomous Assessment & Evaluation Report', rows: res.rows };
    });
  }

  /**
   * Renders any printable autonomous_exam document using an editable document_template to PDF
   */
  async printDocument(dto: AutonomousExamPrintDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const instRes = await query(`SELECT id::text, code, name FROM institution LIMIT 1`);
      const inst = instRes.rows[0] || { id: '1', code: 'DAIT', name: 'Campus ERP Autonomous College' };

      const kindMap: Record<string, string> = {
        hall_ticket: 'hall_ticket',
        barcode: 'barcode',
        exam_fee_receipt: 'exam_fee_receipt',
        question_paper: 'question_paper',
        model_answer: 'question_paper',
        grade_card: 'grade_card',
        transcript: 'transcript',
        result_summary: 'result_report',
        result_ledger: 'result_report',
        moderator_list: 'result_report',
        seating_plan: 'result_report',
        attainment_report: 'result_report',
      };
      const dbKind = kindMap[dto.document_kind] || 'result_report';

      let tmpl: any = null;
      if (dto.template_id) {
        const tRes = await query(
          `SELECT * FROM document_template WHERE id = $1 AND module_code = 'autonomous_exam'`,
          [Number(dto.template_id)]
        );
        tmpl = tRes.rows[0] || null;
      }
      if (!tmpl) {
        const tRes = await query(
          `SELECT * FROM document_template
           WHERE module_code = 'autonomous_exam' AND kind = $1 AND is_active = true
           ORDER BY is_default DESC, id ASC LIMIT 1`,
          [dbKind]
        );
        tmpl = tRes.rows[0] || null;
      }

      const orientation = tmpl?.orientation || 'portrait';
      const vars: Record<string, string> = {
        institute_name: inst.name,
        institute_code: inst.code,
        report_title: `Controller of Examinations — ${dto.document_kind.replace(/_/g, ' ').toUpperCase()}`,
        generated_at: formatDdMmYyyy(new Date()) || '15/12/2026',
        exam_session: 'Autonomous Examination Session',
        semester_no: '1',
        student_name: 'Enrolled Candidate',
        prn: 'PRN000001',
        admission_no: 'ADM-0001',
        detention_remark: 'Eligible',
        barcode: 'BC-AUTO-0001',
        dummy_no: 'DMY-9001',
        course_code: 'CS101',
        course_title: 'Autonomous Assessment Paper',
        max_marks: '60',
        duration_min: '180',
        receipt_no: 'EXF-01001',
        paid_date: formatDdMmYyyy(new Date()) || '15/12/2026',
        amount: '1500.00',
        serial_no: 'GC-05001',
        sgpa: '9.00',
        cgpa: '8.95',
        remarks: 'First Class with Distinction',
        courses_table: '<table><tr><td>CS101</td><td>Regular</td></tr></table>',
        course_table: '<table><tr><td>CS101</td><td>A+</td><td>9.00</td></tr></table>',
        questions_html: '<ol><li>Section A Compulsory Questions (Page 1 of 1)</li></ol>',
        content_html: `<p>Document Kind: ${dto.document_kind} | Entity Reference: ${dto.entity_id || 'ALL'}</p>`,
      };

      const renderedHtml = [
        `<div style="font-family:'Public Sans',sans-serif;color:#22272B;">`,
        interpolateHtml(tmpl?.layout?.header_html, vars),
        interpolateHtml(tmpl?.body_html || '<div><h3>{{report_title}}</h3>{{content_html}}</div>', vars),
        interpolateHtml(tmpl?.layout?.footer_html, vars),
        `</div>`,
      ].join('\n');

      const pdfBuffer = buildPdf14Buffer(renderedHtml, orientation);
      const fileName = `autonomous_exam_${dto.document_kind}_${Date.now()}.pdf`;
      const storageKey = `autonomous_exam/prints/${fileName}`;

      const fileIns = await query(
        `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
         VALUES ($1, $2, 'application/pdf', $3, $4)
         RETURNING id::text`,
        [storageKey, fileName, pdfBuffer.byteLength, user?.userId ? Number(user.userId) : null]
      );
      const fileId = fileIns.rows[0].id;

      const jobIns = await query(
        `INSERT INTO export_job (module_code, report_code, format, filters, status, file_id, created_by)
         VALUES ('autonomous_exam', $1, 'pdf', $2::jsonb, 'done', $3, $4)
         RETURNING id::text`,
        [
          dto.document_kind,
          JSON.stringify({ entity_id: dto.entity_id || null }),
          Number(fileId),
          user?.userId ? Number(user.userId) : null,
        ]
      );

      await writeAuditInTx(query, user?.userId, 'autonomous_exam.print', jobIns.rows[0].id, 'RENDER_PDF', {
        document_kind: dto.document_kind,
        template_id: tmpl?.id ? String(tmpl.id) : null,
      });

      return {
        status: 'done',
        document_kind: dto.document_kind,
        template_id: tmpl?.id ? String(tmpl.id) : null,
        export_job_id: jobIns.rows[0].id,
        file_id: fileId,
        file_name: fileName,
        pdf_url: `/files/${storageKey}`,
        byte_length: pdfBuffer.byteLength,
        pdf_base64: pdfBuffer.toString('base64'),
        rendered_html: renderedHtml,
        worker_payload: {
          institutionId: String(inst.id),
          exportJobId: jobIns.rows[0].id,
          templateId: tmpl?.id ? String(tmpl.id) : undefined,
          reportCode: dto.document_kind,
          orientation,
          renderedHtml,
        },
      };
    });
  }

  /**
   * Student Web Dashboard & Answer Sheet View (Business Rule 2 & 3)
   */
  async getStudentPortalDashboard(studentIdParam: string | undefined, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      let studentId = studentIdParam ? Number(studentIdParam) : null;
      if (!studentId && user?.userId) {
        const sRes = await query(
          `SELECT s.id FROM student s JOIN app_user u ON u.person_id = s.person_id WHERE u.id = $1`,
          [Number(user.userId)]
        );
        studentId = sRes.rows[0]?.id || null;
      }
      if (!studentId) {
        const first = await query(`SELECT id FROM student ORDER BY id ASC LIMIT 1`);
        studentId = first.rows[0]?.id || null;
      }
      if (!studentId) {
        return {
          student: null,
          assessments: [],
          exam_forms: [],
          hall_tickets: [],
          published_results: [],
          course_results: [],
          grade_cards: [],
          revaluation_requests: [],
          transcript_requests: [],
          detention_records: [],
          malpractice_cases: [],
        };
      }

      const [
        studRes,
        assessmentsRes,
        formsRes,
        ticketsRes,
        termRes,
        courseRes,
        gradeCardsRes,
        revalRes,
        transcriptRes,
        detentionRes,
        malpracticeRes,
      ] = await Promise.all([
        query(
          `SELECT s.id::text, s.admission_no, s.prn, s.roll_no,
                  TRIM(COALESCE(p.first_name,'') || ' ' || COALESCE(p.last_name,'')) AS student_name
           FROM student s JOIN person p ON p.id = s.person_id WHERE s.id = $1`,
          [studentId]
        ),
        query(
          `SELECT a.id::text, a.title, a.semester_no, a.status,
                  a.answer_sheet_view_until, es.title AS exam_session_title
           FROM assessment a
           JOIN exam_session es ON es.id = a.exam_session_id
           ORDER BY a.id DESC LIMIT 10`
        ),
        query(
          `SELECT ef.id::text, ef.title, ef.semester_type, ef.fee_applicable, ef.accepts_responses,
                  efa.id::text AS application_id, efa.status AS application_status,
                  efa.fee_amount::text, efa.payment_id::text, efa.acknowledged_offline
           FROM exam_form ef
           LEFT JOIN exam_form_application efa ON efa.exam_form_id = ef.id AND efa.student_id = $1
           WHERE ef.is_active = true
           ORDER BY ef.id DESC`,
          [studentId]
        ),
        query(
          `SELECT ht.id::text, ht.exam_id::text, e.name AS exam_name,
                  c.code AS course_code, c.title AS course_title,
                  ht.eligible, ht.block_reason, ht.issued_at,
                  sa.seat_row, sa.seat_col, eh.name AS hall_name
           FROM hall_ticket ht
           JOIN exam e ON e.id = ht.exam_id
           LEFT JOIN course_offering co ON co.id = e.offering_id
           LEFT JOIN course c ON c.id = co.course_id
           LEFT JOIN exam_paper ep ON ep.exam_id = e.id
           LEFT JOIN exam_attempt ea ON ea.paper_id = ep.id AND ea.student_id = ht.student_id
           LEFT JOIN seat_assignment sa ON sa.attempt_id = ea.id
           LEFT JOIN exam_hall eh ON eh.id = sa.hall_id
           WHERE ht.student_id = $1
           ORDER BY ht.id DESC`,
          [studentId]
        ),
        query(
          `SELECT tr.id::text, er.title AS result_title, t.name AS term_name,
                  tr.sgpa::text, tr.cgpa::text, tr.credits_earned::text, tr.published_at
           FROM term_result tr
           JOIN term t ON t.id = tr.term_id
           LEFT JOIN exam_result er ON er.id = tr.exam_result_id
           WHERE tr.student_id = $1 AND (tr.published_at IS NOT NULL OR er.status IN ('published','locked'))
           ORDER BY tr.id DESC`,
          [studentId]
        ),
        query(
          `SELECT cr.id::text, c.code AS course_code, c.title AS course_title, c.credits::text,
                  cr.internal_marks::text, cr.external_marks::text, cr.total_marks::text,
                  COALESCE((SELECT SUM(ga.marks) FROM grace_award ga WHERE ga.course_result_id = cr.id), 0)::text AS grace_marks,
                  cr.grade, cr.grade_points::text, cr.result
           FROM course_result cr
           JOIN course_registration reg ON reg.id = cr.registration_id
           JOIN course_offering co ON co.id = reg.offering_id
           JOIN course c ON c.id = co.course_id
           LEFT JOIN exam_result er ON er.id = cr.exam_result_id
           WHERE reg.student_id = $1 AND (er.id IS NULL OR er.status IN ('published','locked'))
           ORDER BY c.code ASC`,
          [studentId]
        ),
        query(
          `SELECT gci.id::text, gci.serial_no, gci.issued_on::text, er.title AS result_title
           FROM grade_card_issue gci
           LEFT JOIN exam_result er ON er.id = gci.exam_result_id
           WHERE gci.student_id = $1 ORDER BY gci.id DESC`,
          [studentId]
        ),
        query(
          `SELECT rr.id::text, rr.attempt_id::text, rr.kind, rr.status,
                  rr.old_marks::text, rr.revised_marks::text,
                  c.code AS course_code, e.name AS exam_name
           FROM revaluation_request rr
           JOIN exam_attempt ea ON ea.id = rr.attempt_id
           JOIN exam_paper ep ON ep.id = ea.paper_id
           JOIN exam e ON e.id = ep.exam_id
           LEFT JOIN course_offering co ON co.id = ep.offering_id
           LEFT JOIN course c ON c.id = co.course_id
           WHERE ea.student_id = $1
           ORDER BY rr.id DESC`,
          [studentId]
        ),
        query(
          `SELECT id::text, kind, copies, status FROM transcript_request WHERE student_id = $1 ORDER BY id DESC`,
          [studentId]
        ),
        query(
          `SELECT dr.id::text, a.title AS assessment_title, dr.kind, dr.reason, dr.fee_amount::text
           FROM detention_record dr
           JOIN assessment a ON a.id = dr.assessment_id
           WHERE dr.student_id = $1 ORDER BY dr.id DESC`,
          [studentId]
        ),
        query(
          `SELECT mc.id::text, e.name AS exam_name, mc.description, mc.rule_code, mc.action, mc.status
           FROM malpractice_case mc
           JOIN exam e ON e.id = mc.exam_id
           WHERE mc.student_id = $1 ORDER BY mc.id DESC`,
          [studentId]
        ),
      ]);

      return {
        student: studRes.rows[0] || null,
        assessments: assessmentsRes.rows.map((a: any) => ({
          ...a,
          answer_sheet_view_open: !a.answer_sheet_view_until || new Date(a.answer_sheet_view_until).getTime() >= Date.now(),
          answer_sheet_view_until_ddmmyyyy: formatDdMmYyyy(a.answer_sheet_view_until),
        })),
        exam_forms: formsRes.rows,
        hall_tickets: ticketsRes.rows,
        published_results: termRes.rows,
        course_results: courseRes.rows,
        grade_cards: gradeCardsRes.rows,
        revaluation_requests: revalRes.rows,
        transcript_requests: transcriptRes.rows,
        detention_records: detentionRes.rows,
        malpractice_cases: malpracticeRes.rows,
      };
    });
  }

  async downloadStudentHallTicket(examId: string, studentIdParam: string | undefined, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      let studentId = studentIdParam ? Number(studentIdParam) : null;
      if (!studentId && user?.userId) {
        const sRes = await query(
          `SELECT s.id FROM student s JOIN app_user u ON u.person_id = s.person_id WHERE u.id = $1`,
          [Number(user.userId)]
        );
        studentId = sRes.rows[0]?.id || null;
      }
      const htRes = await query(
        `SELECT ht.*, e.name AS exam_name, a.semester_no
         FROM hall_ticket ht
         JOIN exam e ON e.id = ht.exam_id
         LEFT JOIN assessment a ON a.id = e.assessment_id
         WHERE ht.exam_id = $1 AND ht.student_id = $2`,
        [Number(examId), studentId]
      );
      if (htRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'HALL_TICKET_NOT_FOUND', message: 'Hall ticket not issued yet' }, HttpStatus.NOT_FOUND);
      }
      const ht = htRes.rows[0];
      if (!ht.eligible) {
        throw new HttpException(
          {
            title: 'Hall Ticket Blocked',
            code: 'HALL_TICKET_BLOCKED_UNPAID_FEES',
            message: ht.block_reason || 'Hall ticket is blocked due to unpaid fees or detention',
          },
          HttpStatus.FORBIDDEN
        );
      }
      return {
        id: String(ht.id),
        exam_id: String(ht.exam_id),
        exam_name: ht.exam_name,
        semester_no: ht.semester_no,
        eligible: true,
        issued_at_ddmmyyyy: formatDdMmYyyy(ht.issued_at),
      };
    });
  }

  /**
   * Business Rule 2: Answer-sheet viewing closes at answer_sheet_view_until on the assessment!
   */
  async viewStudentAnswerSheet(examId: string, studentIdParam: string | undefined, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      let studentId = studentIdParam ? Number(studentIdParam) : null;
      if (!studentId && user?.userId) {
        const sRes = await query(
          `SELECT s.id FROM student s JOIN app_user u ON u.person_id = s.person_id WHERE u.id = $1`,
          [Number(user.userId)]
        );
        studentId = sRes.rows[0]?.id || null;
      }

      const bRes = await query(
        `SELECT ab.id::text, ab.scan_file_id::text, ab.annotations, ab.status,
                ea.id::text AS attempt_id, ea.total_marks::text,
                a.answer_sheet_view_until, e.name AS exam_name
         FROM exam e
         JOIN assessment a ON a.id = e.assessment_id
         JOIN exam_paper ep ON ep.exam_id = e.id
         JOIN exam_attempt ea ON ea.paper_id = ep.id
         LEFT JOIN answer_booklet ab ON ab.attempt_id = ea.id
         WHERE e.id = $1 AND ea.student_id = $2
         LIMIT 1`,
        [Number(examId), studentId]
      );
      if (bRes.rows.length === 0) {
        throw new HttpException({ title: 'Not Found', code: 'ANSWER_SHEET_NOT_FOUND', message: 'Answer sheet attempt not found' }, HttpStatus.NOT_FOUND);
      }
      const row = bRes.rows[0];

      // Business Rule 2 enforcement: closes at answer_sheet_view_until
      this.opsService.assertAnswerSheetViewOpen(row.answer_sheet_view_until);

      return {
        attempt_id: row.attempt_id,
        exam_name: row.exam_name,
        total_marks: row.total_marks,
        scan_file_id: row.scan_file_id,
        annotations: row.annotations || {},
        view_open_until_ddmmyyyy: formatDdMmYyyy(row.answer_sheet_view_until),
      };
    });
  }
}
