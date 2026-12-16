import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import { AcademicPlanningReportsService } from '../academic-planning/academic-planning-reports.service.js';
import { OnlineExamDeliveryService } from '../online-exam/online-exam-delivery.service.js';
import { ResultAnalysisAnalyticsService } from '../result-analysis/result-analysis-analytics.service.js';
import { AssignmentsGradingService } from '../assignments/assignments-grading.service.js';
import { LmsService } from '../lms/lms.service.js';
import { FeesReportsStudentService } from '../fees/fees-reports-student.service.js';
import { AdmissionsCoreService } from '../admissions/admissions-core.service.js';
import { MentoringService } from './mentoring.service.js';
import { PrintMentoringDocumentDto } from './dto/mentoring.dto.js';

export interface MentoringReportCatalogItem {
  code: string;
  title: string;
  description: string;
}

export const MENTORING_REPORTS_CATALOG: MentoringReportCatalogItem[] = [
  {
    code: 'meetings_report',
    title: 'Mentoring Meetings Report',
    description:
      'Recent-to-old mentoring meetings register with advanced filters, semester scoping, mentee attendance status (Present/Absent), attachments view, multi-line mentor replies, and mentor signature provision.',
  },
  {
    code: 'mentor_count_report',
    title: 'Mentor Mentee Count Report',
    description:
      'Mentor-wise active & inactive mentee counts, meetings conducted, attendance percentage, questionnaire response count, and advanced filters across department, semester, section, and designation.',
  },
  {
    code: 'mentees_detail_report',
    title: 'Mentees Detail Report – Mentor Assignment Visibility',
    description:
      'Student-wise mentoring directory ordered by Admission Serial Number showing assigned, inactive, and unassigned mentor visibility, assignment duration, and meeting participation.',
  },
  {
    code: 'class_mapping_report',
    title: 'Class-wise Mentor Mapping Report – Mentees Detail Report',
    description:
      'Program, semester, and class/section-wise mentor mapping summary showing total students, mapped mentees, unmapped students, mapping coverage %, and assigned faculty mentors per class.',
  },
];

@Injectable()
export class MentoringReports360Service {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly core: MentoringService,
    private readonly academicPlanningReports: AcademicPlanningReportsService,
    private readonly onlineExamDelivery: OnlineExamDeliveryService,
    private readonly resultAnalysisAnalytics: ResultAnalysisAnalyticsService,
    private readonly assignmentsGrading: AssignmentsGradingService,
    private readonly lmsService: LmsService,
    private readonly feesReportsStudent: FeesReportsStudentService,
    private readonly admissionsCore: AdmissionsCoreService
  ) {}

  // =========================================================================
  // 1. MODULE SWITCH RESOLUTION & DEDICATED READ ADAPTERS FOR 360 MENTEE VIEW
  // =========================================================================

  private async getModuleSwitchesMapInTx(
    query: any,
    moduleCodes: string[]
  ): Promise<Record<string, boolean>> {
    const res = await query(
      `SELECT mc.code,
              (mc.is_core = true OR (tm.enabled = true AND (tm.expires_on IS NULL OR tm.expires_on >= now()))) AS is_enabled
       FROM module_catalog mc
       LEFT JOIN tenant_module tm ON tm.module_code = mc.code
       WHERE mc.code = ANY($1::text[])`,
      [moduleCodes]
    );
    const out: Record<string, boolean> = {};
    for (const c of moduleCodes) out[c] = false;
    for (const r of res.rows) {
      out[r.code] = Boolean(r.is_enabled);
    }
    return out;
  }

  private disabledDomainSection(moduleCode: string, label: string) {
    return {
      module_code: moduleCode,
      enabled: false,
      code: 'MODULE_DISABLED',
      message: `${label} module ('${moduleCode}') is switched off for this college.`,
      data: null,
    };
  }

  /**
   * Read API for Library domain (library_member, library_loan, library_copy, library_title, library_fine)
   */
  async readStudentLibraryData(personId: number) {
    return this.tenantDb.execute(async ({ query }) => {
      const memberRes = await query(
        `SELECT id::text, card_no, member_type, max_books, valid_to::text
         FROM library_member
         WHERE person_id = $1
         LIMIT 1`,
        [personId]
      );
      const member = memberRes.rows[0] || null;
      if (!member) {
        return {
          member: null,
          summary: { active_loans: 0, total_loans: 0, overdue_loans: 0, total_fines_inr: '0.00' },
          loans: [],
          fines: [],
        };
      }

      const loansRes = await query(
        `SELECT ll.id::text, lc.accession_no, lt.title, lt.authors, lt.medium,
                ll.issued_at, ll.due_on::text, ll.returned_at, ll.renewals,
                (ll.returned_at IS NULL AND ll.due_on < CURRENT_DATE) AS is_overdue
         FROM library_loan ll
         JOIN library_copy lc ON lc.id = ll.copy_id
         JOIN library_title lt ON lt.id = lc.title_id
         WHERE ll.member_id = $1
         ORDER BY ll.issued_at DESC`,
        [Number(member.id)]
      );

      const finesRes = await query(
        `SELECT lf.id::text, lf.loan_id::text, lf.amount::numeric(10,2)::text AS amount,
                lf.reason, lf.settled_via
         FROM library_fine lf
         JOIN library_loan ll ON ll.id = lf.loan_id
         WHERE ll.member_id = $1
         ORDER BY lf.id DESC`,
        [Number(member.id)]
      );

      let totalFinePaise = 0;
      for (const f of finesRes.rows) {
        const [rs, ps = '00'] = String(f.amount || '0.00').split('.');
        totalFinePaise += Number(rs) * 100 + Number(ps.padEnd(2, '0').slice(0, 2));
      }
      const totalFinesInr = `${Math.floor(totalFinePaise / 100)}.${String(totalFinePaise % 100).padStart(2, '0')}`;

      return {
        member: {
          ...member,
          valid_to_ddmmyyyy: member.valid_to ? this.core.formatDateDdMmYyyy(member.valid_to) : null,
        },
        summary: {
          active_loans: loansRes.rows.filter((l: any) => !l.returned_at).length,
          total_loans: loansRes.rows.length,
          overdue_loans: loansRes.rows.filter((l: any) => l.is_overdue).length,
          total_fines_inr: totalFinesInr,
        },
        loans: loansRes.rows.map((l: any) => ({
          ...l,
          issued_at_ddmmyyyy: this.core.formatDateDdMmYyyy(l.issued_at),
          due_on_ddmmyyyy: this.core.formatDateDdMmYyyy(l.due_on),
          returned_at_ddmmyyyy: l.returned_at ? this.core.formatDateDdMmYyyy(l.returned_at) : null,
        })),
        fines: finesRes.rows,
      };
    });
  }

  /**
   * Read API for Institute Events domain (event_participant, event)
   */
  async readStudentEventsData(personId: number) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT e.id::text AS event_id, e.title, e.category, e.venue, e.status,
                e.starts_at, e.ends_at,
                COALESCE(d.name, 'Institute-wide') AS department_name,
                ep.role, ep.confirmed, ep.attended
         FROM event_participant ep
         JOIN event e ON e.id = ep.event_id
         LEFT JOIN department d ON d.id = e.department_id
         WHERE ep.person_id = $1
         ORDER BY e.starts_at DESC`,
        [personId]
      );
      return {
        summary: {
          registered_events: res.rows.length,
          attended_events: res.rows.filter((r: any) => r.attended === true).length,
        },
        events: res.rows.map((r: any) => ({
          ...r,
          starts_at_ddmmyyyy: this.core.formatDateDdMmYyyy(r.starts_at),
          ends_at_ddmmyyyy: this.core.formatDateDdMmYyyy(r.ends_at),
        })),
      };
    });
  }

  /**
   * Read API for Online Feedback domain (feedback_response, feedback_survey, feedback_type)
   */
  async readStudentFeedbackData(personId: number) {
    return this.tenantDb.execute(async ({ query }) => {
      const res = await query(
        `SELECT fr.id::text, fs.id::text AS survey_id, fs.title AS survey_title,
                ft.name AS feedback_type, ft.stakeholder,
                fs.is_anonymous, fr.submitted_at
         FROM feedback_response fr
         JOIN feedback_survey fs ON fs.id = fr.survey_id
         JOIN feedback_type ft ON ft.id = fs.type_id
         WHERE fr.respondent_person_id = $1
         ORDER BY fr.submitted_at DESC`,
        [personId]
      );
      return {
        summary: {
          submitted_surveys_count: res.rows.length,
        },
        submissions: res.rows.map((r: any) => ({
          ...r,
          submitted_at_ddmmyyyy: this.core.formatDateDdMmYyyy(r.submitted_at),
        })),
      };
    });
  }

  /**
   * Read API for Admission Interview Details & Student Consent / Declaration Form
   */
  private async readStudentInterviewAndConsentInTx(
    query: any,
    studentId: number,
    personId: number,
    admissionsEnabled: boolean,
    crmEnabled: boolean
  ) {
    let interviewSection: any;
    if (!admissionsEnabled && !crmEnabled) {
      interviewSection = this.disabledDomainSection('admissions', 'Admissions & Interview');
    } else {
      const enqRes = await query(
        `SELECT ae.id::text, ae.applicant_name, ae.source, ae.status, ae.stage, ae.score, ae.created_at,
                prog.name AS program_name
         FROM admission_enquiry ae
         LEFT JOIN program prog ON prog.id = ae.program_id
         WHERE ae.student_id = $1
            OR ae.email = (SELECT email FROM person WHERE id = $2)
         ORDER BY ae.id DESC`,
        [studentId, personId]
      );

      const evalScoresRes = await query(
        `SELECT ces.form_response_id::text, cer.name AS round_name, cer.max_score::text,
                ces.score::text, ces.result, ces.remarks,
                TRIM(CONCAT(ep.first_name, ' ', COALESCE(ep.last_name, ''))) AS evaluator_name
         FROM crm_evaluation_score ces
         JOIN crm_evaluation_round cer ON cer.id = ces.round_id
         JOIN form_response fr ON fr.id = ces.form_response_id
         LEFT JOIN app_user eu ON eu.id = ces.evaluator_user_id
         LEFT JOIN person ep ON ep.id = eu.person_id
         WHERE fr.student_id = $1 OR fr.respondent_person_id = $2
         ORDER BY cer.seq ASC`,
        [studentId, personId]
      );

      const followupsRes = await query(
        `SELECT ef.id::text, ef.channel, ef.note, ef.next_on::text, ef.at
         FROM enquiry_followup ef
         JOIN admission_enquiry ae ON ae.id = ef.enquiry_id
         WHERE ae.student_id = $1
         ORDER BY ef.at DESC`,
        [studentId]
      );

      interviewSection = {
        module_code: crmEnabled ? 'admission_crm' : 'admissions',
        enabled: true,
        data: {
          enquiries: enqRes.rows.map((e: any) => ({
            ...e,
            created_at_ddmmyyyy: this.core.formatDateDdMmYyyy(e.created_at),
          })),
          evaluation_rounds: evalScoresRes.rows,
          counsellor_notes: followupsRes.rows.map((f: any) => ({
            ...f,
            at_ddmmyyyy: this.core.formatDateDdMmYyyy(f.at),
          })),
        },
      };
    }

    let consentSection: any;
    if (!admissionsEnabled) {
      consentSection = this.disabledDomainSection('admissions', 'Admissions Consent / Declaration Form');
    } else {
      const formsRes = await query(
        `SELECT fr.id::text, fd.title AS form_title, fd.purpose, fd.category,
                fr.status, fr.answers, fr.submitted_at
         FROM form_response fr
         JOIN form_definition fd ON fd.id = fr.form_id
         WHERE fr.student_id = $1 OR fr.respondent_person_id = $2
         ORDER BY fr.submitted_at DESC`,
        [studentId, personId]
      );

      const docsRes = await query(
        `SELECT pd.id::text, COALESCE(lv.label, pd.title, 'Admission Declaration / KYC') AS document_type,
                pd.status AS verification_status, sf.file_name,
                CASE WHEN sf.storage_key IS NOT NULL THEN '/files/' || sf.storage_key ELSE NULL END AS download_url
         FROM person_document pd
         LEFT JOIN lookup_value lv ON lv.id = pd.document_type_id
         LEFT JOIN stored_file sf ON sf.id = pd.file_id
         WHERE pd.person_id = $1
         ORDER BY pd.id DESC`,
        [personId]
      );

      consentSection = {
        module_code: 'admissions',
        enabled: true,
        data: {
          declaration_acknowledged: formsRes.rows.length > 0 || docsRes.rows.length > 0,
          declaration_statement:
            'I hereby declare that all academic, personal, and guardian particulars furnished at admission are true, and I undertake to abide by the institutional mentoring, attendance, and anti-ragging code of conduct.',
          submitted_forms: formsRes.rows.map((r: any) => ({
            ...r,
            submitted_at_ddmmyyyy: this.core.formatDateDdMmYyyy(r.submitted_at),
          })),
          supporting_documents: docsRes.rows,
        },
      };
    }

    return { interviewSection, consentSection };
  }

  /**
   * 360-Degree Mentee View:
   * Business Rule: "The mentee view reads attendance, results, assignments, library,
   * LMS, events, feedback and fees through each module's read API, respecting that module's switch."
   */
  async getMentee360View(studentIdInput: string) {
    const baseCtx = await this.tenantDb.execute(async ({ query }) => {
      const sid = Number(studentIdInput);
      const stuRes = await query(
        `SELECT
           s.id::text AS student_id,
           s.person_id::text,
           s.admission_no,
           s.erp_id,
           s.grn_no,
           s.prn,
           s.abc_id,
           s.roll_no,
           s.serial_no,
           s.status,
           s.admitted_on::text,
           s.nationality,
           s.domicile_state,
           p.first_name,
           p.last_name,
           TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))) AS full_name,
           p.gender,
           p.date_of_birth::text,
           p.extra->>'blood_group' AS blood_group,
           p.email::text,
           p.phone,
           p.address,
           u.id::text AS student_user_id,
           sec.id::text AS section_id,
           sec.name AS section_name,
           t.id::text AS term_id,
           t.name AS term_name,
           b.start_year,
           b.end_year,
           prog.id::text AS program_id,
           prog.code AS program_code,
           prog.name AS program_name,
           d.id::text AS department_id,
           d.code AS department_code,
           d.name AS department_name
         FROM student s
         JOIN person p ON p.id = s.person_id
         LEFT JOIN app_user u ON u.person_id = s.person_id
         LEFT JOIN LATERAL (
           SELECT se.section_id
           FROM student_enrollment se
           WHERE se.student_id = s.id
           ORDER BY (se.status = 'active') DESC, se.id DESC
           LIMIT 1
         ) enr ON true
         LEFT JOIN section sec ON sec.id = enr.section_id
         LEFT JOIN term t ON t.id = sec.term_id
         LEFT JOIN batch b ON b.id = sec.batch_id
         LEFT JOIN program prog ON prog.id = b.program_id
         LEFT JOIN department d ON d.id = prog.department_id
         WHERE s.id = $1`,
        [sid]
      );

      if (stuRes.rows.length === 0) {
        throw new HttpException(
          { title: 'Student Not Found', code: 'STUDENT_NOT_FOUND', message: `Mentee '${studentIdInput}' not found` },
          HttpStatus.NOT_FOUND
        );
      }
      const student = stuRes.rows[0];
      const personId = Number(student.person_id);

      const guardiansRes = await query(
        `SELECT g.id::text, g.relation, g.occupation, g.annual_income::text,
                TRIM(CONCAT(gp.first_name, ' ', COALESCE(gp.last_name, ''))) AS name,
                gp.email::text, gp.phone
         FROM guardian g
         JOIN person gp ON gp.id = g.person_id
         WHERE g.student_id = $1
         ORDER BY g.id ASC`,
        [sid]
      );

      // Mentoring history (meetings, attendance, questionnaire responses) & Previous Mentors
      const mentorHistoryRes = await query(
        `SELECT ma.id::text, ma.mentor_id::text, ma.from_date::text, ma.to_date::text,
                (ma.to_date IS NULL OR ma.to_date >= CURRENT_DATE) AS is_active,
                e.employee_code AS mentor_code, e.designation,
                TRIM(CONCAT(ep.first_name, ' ', COALESCE(ep.last_name, ''))) AS mentor_name,
                ep.email::text AS mentor_email, ep.phone AS mentor_phone,
                COALESCE(ed.name, '-') AS department_name
         FROM mentor_assignment ma
         JOIN employee e ON e.id = ma.mentor_id
         JOIN person ep ON ep.id = e.person_id
         LEFT JOIN department ed ON ed.id = e.department_id
         WHERE ma.student_id = $1
         ORDER BY (ma.to_date IS NULL OR ma.to_date >= CURRENT_DATE) DESC, ma.from_date DESC, ma.id DESC`,
        [sid]
      );

      const transfersHistoryRes = await query(
        `SELECT mt.id::text, mt.status, mt.reason, mt.requested_at, mt.decided_at,
                TRIM(CONCAT(fp.first_name, ' ', COALESCE(fp.last_name, ''))) AS from_mentor_name,
                TRIM(CONCAT(tp.first_name, ' ', COALESCE(tp.last_name, ''))) AS to_mentor_name
         FROM mentee_transfer mt
         JOIN employee fe ON fe.id = mt.from_mentor_id
         JOIN person fp ON fp.id = fe.person_id
         JOIN employee te ON te.id = mt.to_mentor_id
         JOIN person tp ON tp.id = te.person_id
         WHERE mt.student_id = $1
         ORDER BY mt.requested_at DESC`,
        [sid]
      );

      const meetingsRes = await query(
        `SELECT mm.id::text, mm.agenda, mm.held_at, mm.remarks, mm.meeting_link,
                mp.attended, mp.mentee_feedback,
                TRIM(CONCAT(ep.first_name, ' ', COALESCE(ep.last_name, ''))) AS mentor_name,
                e.employee_code AS mentor_code
         FROM mentoring_participant mp
         JOIN mentoring_meeting mm ON mm.id = mp.meeting_id
         JOIN employee e ON e.id = mm.mentor_id
         JOIN person ep ON ep.id = e.person_id
         WHERE mp.student_id = $1
         ORDER BY mm.held_at DESC, mm.id DESC`,
        [sid]
      );

      const responsesRes = await query(
        `SELECT mr.meeting_id::text, mr.question_id::text, mr.response, mr.mentor_reply,
                mq.body AS question_body, mq.kind AS question_kind,
                mm.agenda AS meeting_agenda, mm.held_at
         FROM mentoring_response mr
         JOIN mentoring_question mq ON mq.id = mr.question_id
         JOIN mentoring_meeting mm ON mm.id = mr.meeting_id
         WHERE mr.student_id = $1
         ORDER BY mm.held_at DESC, mr.question_id ASC`,
        [sid]
      );

      const switches = await this.getModuleSwitchesMapInTx(query, [
        'academic_planning',
        'online_exam',
        'result_analysis',
        'assignments',
        'library',
        'lms',
        'events',
        'online_feedback',
        'fees',
        'admissions',
        'admission_crm',
      ]);

      const { interviewSection, consentSection } = await this.readStudentInterviewAndConsentInTx(
        query,
        sid,
        personId,
        switches.admissions,
        switches.admission_crm
      );

      // Term & course results snapshot (used alongside ResultAnalysis read API when result_analysis is on)
      const termResultsRes = switches.result_analysis
        ? await query(
            `SELECT tr.id::text, t.name AS term_name, tr.sgpa::text, tr.cgpa::text, tr.credits_earned::text, tr.published_at
             FROM term_result tr
             JOIN term t ON t.id = tr.term_id
             WHERE tr.student_id = $1
             ORDER BY t.seq ASC`,
            [sid]
          )
        : { rows: [] };

      return {
        sid,
        personId,
        student,
        guardians: guardiansRes.rows,
        mentorHistory: mentorHistoryRes.rows.map((m: any) => ({
          ...m,
          from_date_ddmmyyyy: this.core.formatDateDdMmYyyy(m.from_date),
          to_date_ddmmyyyy: m.to_date ? this.core.formatDateDdMmYyyy(m.to_date) : 'Ongoing',
        })),
        transfersHistory: transfersHistoryRes.rows.map((t: any) => ({
          ...t,
          requested_at_ddmmyyyy: this.core.formatDateDdMmYyyy(t.requested_at),
          decided_at_ddmmyyyy: t.decided_at ? this.core.formatDateDdMmYyyy(t.decided_at) : null,
        })),
        meetings: meetingsRes.rows.map((m: any) => ({
          ...m,
          held_at_ddmmyyyy: this.core.formatDateDdMmYyyy(m.held_at),
          held_at_ist: this.core.formatDateTimeIst(m.held_at),
        })),
        responses: responsesRes.rows.map((r: any) => ({
          ...r,
          held_at_ddmmyyyy: this.core.formatDateDdMmYyyy(r.held_at),
        })),
        switches,
        interviewSection,
        consentSection,
        termResults: termResultsRes.rows,
      };
    });

    const studentIdStr = String(baseCtx.sid);
    const studentObjForCtx = baseCtx.student as Record<string, any>;
    const studentUserCtx = {
      userId: studentObjForCtx.student_user_id ? String(studentObjForCtx.student_user_id) : undefined,
      personId: String(baseCtx.personId),
      roles: ['Student'],
    };

    // Invoke each module's read API ONLY when that module's switch is enabled!
    const [
      admissionsProfile,
      attendanceSection,
      examSection,
      resultsSection,
      assignmentsSection,
      librarySection,
      lmsSection,
      eventsSection,
      feedbackSection,
      feesSection,
    ] = await Promise.all([
      baseCtx.switches.admissions
        ? this.admissionsCore.getStudent(studentIdStr).catch(() => null)
        : Promise.resolve(null),

      baseCtx.switches.academic_planning
        ? this.academicPlanningReports
            .getStudentPortalDashboard({ student_id: studentIdStr }, studentUserCtx)
            .then((data) => ({ module_code: 'academic_planning', enabled: true, data }))
        : Promise.resolve(this.disabledDomainSection('academic_planning', 'Attendance & Academic Planning')),

      baseCtx.switches.online_exam
        ? this.onlineExamDelivery
            .getStudentPortal({ student_id: studentIdStr }, studentUserCtx)
            .then((data) => ({ module_code: 'online_exam', enabled: true, data }))
        : Promise.resolve(this.disabledDomainSection('online_exam', 'Online Exam')),

      baseCtx.switches.result_analysis
        ? this.resultAnalysisAnalytics
            .getStudentPortal({ student_id: studentIdStr }, studentUserCtx)
            .then((data) => ({
              module_code: 'result_analysis',
              enabled: true,
              data: {
                ...data,
                term_results: baseCtx.termResults,
              },
            }))
        : Promise.resolve(this.disabledDomainSection('result_analysis', 'Result Analysis')),

      baseCtx.switches.assignments
        ? this.assignmentsGrading
            .getStudentPortal({ student_id: studentIdStr }, studentUserCtx)
            .then((data) => ({ module_code: 'assignments', enabled: true, data }))
        : Promise.resolve(this.disabledDomainSection('assignments', 'Assignments')),

      baseCtx.switches.library
        ? this.readStudentLibraryData(baseCtx.personId).then((data) => ({
            module_code: 'library',
            enabled: true,
            data,
          }))
        : Promise.resolve(this.disabledDomainSection('library', 'Library')),

      baseCtx.switches.lms
        ? (studentUserCtx
            ? this.lmsService.getSelfServiceCatalog({}, studentUserCtx)
            : this.lmsService.listEnrollments({
                learner_type: 'student',
                search: baseCtx.student.admission_no,
                limit: 100,
              })
          ).then((rawLms: any) => {
            if (Array.isArray(rawLms?.courses)) {
              const enrolled = rawLms.courses.filter((c: any) => c.is_enrolled);
              return {
                module_code: 'lms',
                enabled: true,
                data: {
                  summary: {
                    enrolled_courses: enrolled.length,
                    completed_courses: enrolled.filter((c: any) => Number(c.progress_pct || 0) >= 100).length,
                  },
                  courses: enrolled,
                },
              };
            }
            const enrollments = (rawLms?.data || []).filter(
              (e: any) => String(e.person_id) === String(baseCtx.personId)
            );
            return {
              module_code: 'lms',
              enabled: true,
              data: {
                summary: {
                  enrolled_courses: enrollments.length,
                  completed_courses: enrollments.filter(
                    (e: any) => e.completed_at || Number(e.progress_pct || 0) >= 100
                  ).length,
                },
                courses: enrollments,
              },
            };
          })
        : Promise.resolve(this.disabledDomainSection('lms', 'Learning Management System')),

      baseCtx.switches.events
        ? this.readStudentEventsData(baseCtx.personId).then((data) => ({
            module_code: 'events',
            enabled: true,
            data,
          }))
        : Promise.resolve(this.disabledDomainSection('events', 'Institute Events')),

      baseCtx.switches.online_feedback
        ? this.readStudentFeedbackData(baseCtx.personId).then((data) => ({
            module_code: 'online_feedback',
            enabled: true,
            data,
          }))
        : Promise.resolve(this.disabledDomainSection('online_feedback', 'Online Feedback')),

      baseCtx.switches.fees
        ? this.feesReportsStudent
            .getStudentPortalDashboard(studentUserCtx || { roles: ['College admin'] }, {
              student_id: studentIdStr,
            })
            .then((data) => ({ module_code: 'fees', enabled: true, data }))
        : Promise.resolve(this.disabledDomainSection('fees', 'Fees')),
    ]);

    const activeMentor = baseCtx.mentorHistory.find((m: any) => m.is_active) || null;
    const previousMentors = baseCtx.mentorHistory.filter((m: any) => !m.is_active);
    const studentObj = baseCtx.student as Record<string, any>;
    const profileObj: Record<string, any> = {
      ...studentObj,
      admitted_on_ddmmyyyy: studentObj.admitted_on
        ? this.core.formatDateDdMmYyyy(String(studentObj.admitted_on))
        : null,
      date_of_birth_ddmmyyyy: studentObj.date_of_birth
        ? this.core.formatDateDdMmYyyy(String(studentObj.date_of_birth))
        : null,
      guardians: admissionsProfile?.guardians || baseCtx.guardians,
      documents: admissionsProfile?.documents || [],
    };

    return {
      profile: profileObj,
      module_switches: baseCtx.switches,
      mentoring: {
        current_mentor: activeMentor,
        previous_mentors: previousMentors,
        all_mentor_assignments: baseCtx.mentorHistory,
        transfer_history: baseCtx.transfersHistory,
        meetings: baseCtx.meetings,
        responses: baseCtx.responses,
        summary: {
          total_meetings: baseCtx.meetings.length,
          attended_meetings: baseCtx.meetings.filter((m: any) => m.attended).length,
          responses_submitted: baseCtx.responses.filter((r: any) => r.response && String(r.response).trim()).length,
          previous_mentors_count: previousMentors.length,
        },
      },
      interview_details: baseCtx.interviewSection,
      consent_declaration: baseCtx.consentSection,
      attendance: attendanceSection,
      exam: examSection,
      results: resultsSection,
      assignments: assignmentsSection,
      library: librarySection,
      lms: lmsSection,
      events: eventsSection,
      feedback: feedbackSection,
      fees: feesSection,
    };
  }

  // =========================================================================
  // 2. MENTORING REPORTS ENGINE (4 REPORT CODES + ADVANCED FILTERS + CSV)
  // =========================================================================

  getReportsCatalog() {
    return {
      reports: MENTORING_REPORTS_CATALOG,
      total: MENTORING_REPORTS_CATALOG.length,
      semester_filtering_clarification:
        'Selecting a Semester (Term) scopes Mentoring Meetings to meetings explicitly tagged with that semester, held within the semester date window, or attended by students enrolled in that semester; and scopes Mentor/Mentee reports to students enrolled in sections of that semester.',
    };
  }

  private async buildMenteesDetailReportInTx(
    query: any,
    q: Record<string, any>,
    semesterClarification: string,
    signatureProvision: Record<string, any>
  ): Promise<Record<string, any>> {
    const params: any[] = [];
    const where: string[] = [`s.status = 'active'`];

    if (q.department_id && q.department_id !== 'all') {
      params.push(Number(q.department_id));
      where.push(`d.id = $${params.length}`);
    }
    if (q.program_id && q.program_id !== 'all') {
      params.push(Number(q.program_id));
      where.push(`prog.id = $${params.length}`);
    }
    if (q.term_id && q.term_id !== 'all') {
      params.push(Number(q.term_id));
      where.push(`t.id = $${params.length}`);
    }
    if (q.academic_year_id && q.academic_year_id !== 'all') {
      params.push(Number(q.academic_year_id));
      where.push(`t.academic_year_id = $${params.length}`);
    }
    if (q.section_id && q.section_id !== 'all') {
      params.push(Number(q.section_id));
      where.push(`sec.id = $${params.length}`);
    }
    if (q.mentor_id && q.mentor_id !== 'all') {
      params.push(Number(q.mentor_id));
      where.push(`act_ma.mentor_id = $${params.length}`);
    }
    if (q.search && String(q.search).trim()) {
      params.push(`%${String(q.search).trim()}%`);
      where.push(
        `(TRIM(CONCAT(sp.first_name, ' ', COALESCE(sp.last_name, ''))) ILIKE $${params.length}
          OR s.admission_no ILIKE $${params.length}
          OR COALESCE(TRIM(CONCAT(mp.first_name, ' ', COALESCE(mp.last_name, ''))), '') ILIKE $${params.length})`
      );
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rowsRes = await query(
      `SELECT
         s.id::text AS student_id,
         s.serial_no,
         s.admission_no,
         s.roll_no,
         TRIM(CONCAT(sp.first_name, ' ', COALESCE(sp.last_name, ''))) AS student_name,
         sp.email::text AS student_email,
         sp.phone AS student_phone,
         COALESCE(d.code, '-') AS department_code,
         COALESCE(d.name, '-') AS department_name,
         COALESCE(prog.code, '-') AS program_code,
         COALESCE(prog.name, '-') AS program_name,
         COALESCE(t.name, '-') AS semester_name,
         COALESCE(sec.id::text, '') AS section_id,
         COALESCE(sec.name, 'Unassigned Class') AS section_name,
         act_ma.id::text AS active_assignment_id,
         act_ma.mentor_id::text AS mentor_id,
         me.employee_code AS mentor_code,
         TRIM(CONCAT(mp.first_name, ' ', COALESCE(mp.last_name, ''))) AS mentor_name,
         act_ma.from_date::text,
         act_ma.to_date::text,
         (SELECT COUNT(*)::int FROM mentor_assignment prev
          WHERE prev.student_id = s.id AND prev.to_date IS NOT NULL AND prev.to_date < CURRENT_DATE) AS previous_mentors_count,
         (SELECT COUNT(*)::int FROM mentoring_participant mpt WHERE mpt.student_id = s.id) AS total_meetings,
         (SELECT COUNT(*)::int FROM mentoring_participant mpt WHERE mpt.student_id = s.id AND mpt.attended = true) AS attended_meetings
       FROM student s
       JOIN person sp ON sp.id = s.person_id
       LEFT JOIN LATERAL (
         SELECT se.section_id FROM student_enrollment se WHERE se.student_id = s.id ORDER BY (se.status = 'active') DESC, se.id DESC LIMIT 1
       ) enr ON true
       LEFT JOIN section sec ON sec.id = enr.section_id
       LEFT JOIN term t ON t.id = sec.term_id
       LEFT JOIN batch b ON b.id = sec.batch_id
       LEFT JOIN program prog ON prog.id = b.program_id
       LEFT JOIN department d ON d.id = prog.department_id
       LEFT JOIN LATERAL (
         SELECT ma.id, ma.mentor_id, ma.from_date, ma.to_date
         FROM mentor_assignment ma
         WHERE ma.student_id = s.id AND (ma.to_date IS NULL OR ma.to_date >= CURRENT_DATE)
         ORDER BY ma.from_date DESC, ma.id DESC
         LIMIT 1
       ) act_ma ON true
       LEFT JOIN employee me ON me.id = act_ma.mentor_id
       LEFT JOIN person mp ON mp.id = me.person_id
       ${whereSql}
       ORDER BY s.serial_no ASC NULLS LAST, s.admission_no ASC, s.id ASC`,
      params
    );

    let rows = rowsRes.rows.map((r: any) => {
      const visibility = r.active_assignment_id
        ? 'Assigned (Active)'
        : Number(r.previous_mentors_count) > 0
          ? 'Inactive (Past Mentor Only)'
          : 'Unassigned';
      return {
        ...r,
        mentor_name: r.active_assignment_id ? r.mentor_name : 'Unassigned',
        mentor_code: r.active_assignment_id ? r.mentor_code : '-',
        assignment_visibility: visibility,
        from_date_ddmmyyyy: r.from_date ? this.core.formatDateDdMmYyyy(r.from_date) : '-',
        to_date_ddmmyyyy: r.to_date
          ? this.core.formatDateDdMmYyyy(r.to_date)
          : r.active_assignment_id
            ? 'Ongoing'
            : '-',
      };
    });

    if (q.assignment_visibility === 'assigned') {
      rows = rows.filter((r: any) => r.assignment_visibility === 'Assigned (Active)');
    } else if (q.assignment_visibility === 'unassigned') {
      rows = rows.filter((r: any) => r.assignment_visibility === 'Unassigned');
    } else if (q.assignment_visibility === 'inactive_only') {
      rows = rows.filter((r: any) => r.assignment_visibility === 'Inactive (Past Mentor Only)');
    }

    return {
      report_code: 'mentees_detail_report',
      title: 'Mentees Detail Report – Mentor Assignment Visibility',
      semester_filtering_clarification: semesterClarification,
      signature_provision: signatureProvision,
      summary: {
        total_students: rows.length,
        assigned_active_count: rows.filter((r: any) => r.assignment_visibility === 'Assigned (Active)').length,
        inactive_only_count: rows.filter((r: any) => r.assignment_visibility === 'Inactive (Past Mentor Only)').length,
        unassigned_count: rows.filter((r: any) => r.assignment_visibility === 'Unassigned').length,
      },
      rows,
    };
  }

  async runReport(reportCode: string, q: Record<string, any> = {}): Promise<Record<string, any>> {
    return this.tenantDb.execute(async ({ query }): Promise<Record<string, any>> => {
      const settings = await this.core.getSettingsInTx(query);
      let signatureFile: Record<string, any> | null = null;
      if (settings.mentor_signature_file_id) {
        const sf = await query(
          `SELECT id::text, file_name, '/files/' || storage_key AS download_url FROM stored_file WHERE id = $1`,
          [Number(settings.mentor_signature_file_id)]
        );
        signatureFile = sf.rows[0] || null;
      }

      const signatureProvision = {
        show_mentor_signature: settings.show_mentor_signature,
        mentor_signature_label: settings.mentor_signature_label,
        hod_signature_label: settings.hod_signature_label,
        principal_signature_label: settings.principal_signature_label,
        mentor_signature_file: signatureFile,
      };

      const semesterClarification =
        'Semester-wise filtering matches meetings tagged to the selected semester, conducted within the semester start/end dates, or involving mentees enrolled in sections of that semester.';

      if (reportCode === 'meetings_report') {
        const params: any[] = [];
        const where: string[] = [];

        if (q.mentor_id && q.mentor_id !== 'all') {
          params.push(Number(q.mentor_id));
          where.push(`mm.mentor_id = $${params.length}`);
        }
        if (q.department_id && q.department_id !== 'all') {
          params.push(Number(q.department_id));
          where.push(`e.department_id = $${params.length}`);
        }
        if (q.academic_year_id && q.academic_year_id !== 'all') {
          params.push(Number(q.academic_year_id));
          where.push(`(
            t.academic_year_id = $${params.length}
            OR EXISTS (SELECT 1 FROM academic_year ay WHERE ay.id = $${params.length} AND mm.held_at::date BETWEEN ay.starts_on AND ay.ends_on)
          )`);
        }
        if (q.term_id && q.term_id !== 'all') {
          params.push(Number(q.term_id));
          where.push(`(
            mm.term_id = $${params.length}
            OR EXISTS (SELECT 1 FROM term tf WHERE tf.id = $${params.length} AND mm.held_at::date BETWEEN tf.starts_on AND tf.ends_on)
            OR EXISTS (
              SELECT 1 FROM mentoring_participant mpt
              JOIN student_enrollment se ON se.student_id = mpt.student_id
              JOIN section sec ON sec.id = se.section_id
              WHERE mpt.meeting_id = mm.id AND sec.term_id = $${params.length}
            )
          )`);
        }
        if (q.program_id && q.program_id !== 'all') {
          params.push(Number(q.program_id));
          where.push(`EXISTS (
            SELECT 1 FROM mentoring_participant mpp
            JOIN student_enrollment se ON se.student_id = mpp.student_id
            JOIN section sec ON sec.id = se.section_id
            JOIN batch b ON b.id = sec.batch_id
            WHERE mpp.meeting_id = mm.id AND b.program_id = $${params.length}
          )`);
        }
        if (q.section_id && q.section_id !== 'all') {
          params.push(Number(q.section_id));
          where.push(`EXISTS (
            SELECT 1 FROM mentoring_participant mps
            JOIN student_enrollment se ON se.student_id = mps.student_id
            WHERE mps.meeting_id = mm.id AND se.section_id = $${params.length}
          )`);
        }
        if (q.student_id && q.student_id !== 'all') {
          params.push(Number(q.student_id));
          where.push(`EXISTS (SELECT 1 FROM mentoring_participant mps2 WHERE mps2.meeting_id = mm.id AND mps2.student_id = $${params.length})`);
        }
        if (q.from_date) {
          params.push(String(q.from_date).slice(0, 10));
          where.push(`mm.held_at::date >= $${params.length}::date`);
        }
        if (q.to_date) {
          params.push(String(q.to_date).slice(0, 10));
          where.push(`mm.held_at::date <= $${params.length}::date`);
        }
        if (q.attendance_status === 'attended') {
          where.push(`EXISTS (SELECT 1 FROM mentoring_participant mpa WHERE mpa.meeting_id = mm.id AND mpa.attended = true)`);
        } else if (q.attendance_status === 'absent') {
          where.push(`EXISTS (SELECT 1 FROM mentoring_participant mpa WHERE mpa.meeting_id = mm.id AND mpa.attended = false)`);
        }
        if (q.has_attachment === 'true') {
          where.push(`cardinality(mm.file_ids) > 0`);
        }
        if (q.has_questionnaire === 'true') {
          where.push(`(cardinality(mm.question_ids) > 0 OR EXISTS (SELECT 1 FROM mentoring_response mr WHERE mr.meeting_id = mm.id))`);
        }
        if (q.search && String(q.search).trim()) {
          params.push(`%${String(q.search).trim()}%`);
          where.push(`(mm.agenda ILIKE $${params.length} OR COALESCE(mm.remarks, '') ILIKE $${params.length} OR TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))) ILIKE $${params.length})`);
        }

        const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
        // Recent-to-Old meeting order by default
        const orderDir = q.sort_order === 'asc' ? 'ASC' : 'DESC';

        const rowsRes = await query(
          `SELECT
             mm.id::text,
             mm.mentor_id::text,
             e.employee_code AS mentor_code,
             e.designation AS mentor_designation,
             TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))) AS mentor_name,
             COALESCE(d.name, '-') AS department_name,
             COALESCE(t.name, '-') AS semester_name,
             mm.agenda,
             mm.held_at,
             mm.remarks,
             mm.meeting_link,
             (SELECT COALESCE(json_agg(json_build_object(
                'id', sf.id::text,
                'file_name', sf.file_name,
                'mime_type', sf.mime_type,
                'download_url', '/files/' || sf.storage_key
              )), '[]'::json)
              FROM stored_file sf WHERE sf.id = ANY(mm.file_ids)) AS attachments,
             (SELECT COALESCE(json_agg(json_build_object(
                'student_id', s.id::text,
                'serial_no', s.serial_no,
                'admission_no', s.admission_no,
                'student_name', TRIM(CONCAT(sp.first_name, ' ', COALESCE(sp.last_name, ''))),
                'attended', mp.attended,
                'attendance_status', CASE WHEN mp.attended THEN 'Present' ELSE 'Absent' END,
                'mentee_feedback', mp.mentee_feedback
              ) ORDER BY s.serial_no ASC NULLS LAST, s.admission_no ASC), '[]'::json)
              FROM mentoring_participant mp
              JOIN student s ON s.id = mp.student_id
              JOIN person sp ON sp.id = s.person_id
              WHERE mp.meeting_id = mm.id) AS mentee_attendance,
             (SELECT COALESCE(json_agg(json_build_object(
                'question_id', mr.question_id::text,
                'question_body', mq.body,
                'student_id', s.id::text,
                'admission_no', s.admission_no,
                'student_name', TRIM(CONCAT(sp.first_name, ' ', COALESCE(sp.last_name, ''))),
                'response', mr.response,
                'mentor_reply', mr.mentor_reply
              ) ORDER BY s.serial_no ASC NULLS LAST, mr.question_id ASC), '[]'::json)
              FROM mentoring_response mr
              JOIN mentoring_question mq ON mq.id = mr.question_id
              JOIN student s ON s.id = mr.student_id
              JOIN person sp ON sp.id = s.person_id
              WHERE mr.meeting_id = mm.id) AS responses
           FROM mentoring_meeting mm
           JOIN employee e ON e.id = mm.mentor_id
           JOIN person p ON p.id = e.person_id
           LEFT JOIN department d ON d.id = e.department_id
           LEFT JOIN term t ON t.id = mm.term_id
           ${whereSql}
           ORDER BY mm.held_at ${orderDir}, mm.id ${orderDir}`,
          params
        );

        let totalParticipants = 0;
        let totalPresent = 0;
        const rows = rowsRes.rows.map((r: any) => {
          const att = Array.isArray(r.mentee_attendance) ? r.mentee_attendance : [];
          const presentCnt = att.filter((x: any) => x.attended).length;
          const absentCnt = att.length - presentCnt;
          totalParticipants += att.length;
          totalPresent += presentCnt;
          return {
            ...r,
            held_at_ddmmyyyy: this.core.formatDateDdMmYyyy(r.held_at),
            held_at_ist: this.core.formatDateTimeIst(r.held_at),
            participants_count: att.length,
            present_count: presentCnt,
            absent_count: absentCnt,
            attendance_summary: `${presentCnt} Present / ${absentCnt} Absent`,
            attachments_count: Array.isArray(r.attachments) ? r.attachments.length : 0,
          };
        });

        return {
          report_code: 'meetings_report',
          title: 'Mentoring Meetings Report',
          order: orderDir === 'DESC' ? 'recent_to_old' : 'old_to_recent',
          semester_filtering_clarification: semesterClarification,
          signature_provision: signatureProvision,
          summary: {
            total_meetings: rows.length,
            total_participations: totalParticipants,
            total_present: totalPresent,
            total_absent: totalParticipants - totalPresent,
            overall_attendance_pct:
              totalParticipants > 0 ? ((totalPresent / totalParticipants) * 100).toFixed(2) : '0.00',
          },
          rows,
        };
      }

      if (reportCode === 'mentor_count_report') {
        const params: any[] = [];
        const where: string[] = [`e.left_on IS NULL`];

        if (q.department_id && q.department_id !== 'all') {
          params.push(Number(q.department_id));
          where.push(`e.department_id = $${params.length}`);
        }
        if (q.designation && q.designation !== 'all') {
          params.push(String(q.designation));
          where.push(`e.designation ILIKE $${params.length}`);
        }
        if (q.staff_type && q.staff_type !== 'all') {
          params.push(String(q.staff_type));
          where.push(`e.staff_type = $${params.length}`);
        } else {
          where.push(`(e.staff_type = 'teaching' OR EXISTS (SELECT 1 FROM mentor_assignment ma0 WHERE ma0.mentor_id = e.id))`);
        }

        // Scoped subqueries for advanced filters (academic_year_id, term_id, program_id, section_id, date range)
        let studentScopeSql = '';
        if (q.section_id && q.section_id !== 'all') {
          params.push(Number(q.section_id));
          studentScopeSql += ` AND EXISTS (SELECT 1 FROM student_enrollment se WHERE se.student_id = ma.student_id AND se.section_id = $${params.length})`;
        }
        if (q.term_id && q.term_id !== 'all') {
          params.push(Number(q.term_id));
          studentScopeSql += ` AND EXISTS (SELECT 1 FROM student_enrollment se JOIN section sec ON sec.id = se.section_id WHERE se.student_id = ma.student_id AND sec.term_id = $${params.length})`;
        }
        if (q.program_id && q.program_id !== 'all') {
          params.push(Number(q.program_id));
          studentScopeSql += ` AND EXISTS (SELECT 1 FROM student_enrollment se JOIN section sec ON sec.id = se.section_id JOIN batch b ON b.id = sec.batch_id WHERE se.student_id = ma.student_id AND b.program_id = $${params.length})`;
        }
        if (q.academic_year_id && q.academic_year_id !== 'all') {
          params.push(Number(q.academic_year_id));
          studentScopeSql += ` AND EXISTS (SELECT 1 FROM student_enrollment se JOIN section sec ON sec.id = se.section_id JOIN term t ON t.id = sec.term_id WHERE se.student_id = ma.student_id AND t.academic_year_id = $${params.length})`;
        }

        let meetingDateSql = '';
        if (q.from_date) {
          params.push(String(q.from_date).slice(0, 10));
          meetingDateSql += ` AND mm.held_at::date >= $${params.length}::date`;
        }
        if (q.to_date) {
          params.push(String(q.to_date).slice(0, 10));
          meetingDateSql += ` AND mm.held_at::date <= $${params.length}::date`;
        }

        if (q.search && String(q.search).trim()) {
          params.push(`%${String(q.search).trim()}%`);
          where.push(`(TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))) ILIKE $${params.length} OR e.employee_code ILIKE $${params.length})`);
        }

        const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
        const rowsRes = await query(
          `SELECT
             e.id::text AS mentor_id,
             e.employee_code AS mentor_code,
             TRIM(CONCAT(p.first_name, ' ', COALESCE(p.last_name, ''))) AS mentor_name,
             COALESCE(e.designation, '-') AS designation,
             e.staff_type,
             COALESCE(d.code, '-') AS department_code,
             COALESCE(d.name, 'General') AS department_name,
             (SELECT COUNT(*)::int FROM mentor_assignment ma
              WHERE ma.mentor_id = e.id AND (ma.to_date IS NULL OR ma.to_date >= CURRENT_DATE) ${studentScopeSql}) AS active_mentees,
             (SELECT COUNT(*)::int FROM mentor_assignment ma
              WHERE ma.mentor_id = e.id AND ma.to_date IS NOT NULL AND ma.to_date < CURRENT_DATE ${studentScopeSql}) AS inactive_mentees,
             (SELECT COUNT(*)::int FROM mentoring_meeting mm
              WHERE mm.mentor_id = e.id ${meetingDateSql}) AS meetings_held,
             (SELECT COUNT(*)::int FROM mentoring_participant mp
              JOIN mentoring_meeting mm ON mm.id = mp.meeting_id
              WHERE mm.mentor_id = e.id AND mp.attended = true ${meetingDateSql}) AS attended_participations,
             (SELECT COUNT(*)::int FROM mentoring_participant mp
              JOIN mentoring_meeting mm ON mm.id = mp.meeting_id
              WHERE mm.mentor_id = e.id ${meetingDateSql}) AS total_participations,
             (SELECT COUNT(*)::int FROM mentee_transfer mt
              WHERE (mt.from_mentor_id = e.id OR mt.to_mentor_id = e.id) AND mt.status = 'requested') AS pending_transfers
           FROM employee e
           JOIN person p ON p.id = e.person_id
           LEFT JOIN department d ON d.id = e.department_id
           ${whereSql}
           ORDER BY active_mentees DESC, p.first_name ASC`,
          params
        );

        let filtered = rowsRes.rows.map((r: any) => ({
          ...r,
          total_mentees: Number(r.active_mentees) + Number(r.inactive_mentees),
          attendance_pct:
            r.total_participations > 0
              ? ((Number(r.attended_participations) / Number(r.total_participations)) * 100).toFixed(2)
              : '0.00',
        }));

        if (q.assignment_status === 'with_active') {
          filtered = filtered.filter((r: any) => Number(r.active_mentees) > 0);
        } else if (q.assignment_status === 'without_active') {
          filtered = filtered.filter((r: any) => Number(r.active_mentees) === 0);
        }

        return {
          report_code: 'mentor_count_report',
          title: 'Mentor Mentee Count Report',
          semester_filtering_clarification: semesterClarification,
          signature_provision: signatureProvision,
          summary: {
            total_mentors: filtered.length,
            mentors_with_active_mentees: filtered.filter((r: any) => Number(r.active_mentees) > 0).length,
            total_active_mentees: filtered.reduce((acc: number, r: any) => acc + Number(r.active_mentees), 0),
            total_inactive_mentees: filtered.reduce((acc: number, r: any) => acc + Number(r.inactive_mentees), 0),
            total_meetings_held: filtered.reduce((acc: number, r: any) => acc + Number(r.meetings_held), 0),
          },
          rows: filtered,
        };
      }

      if (reportCode === 'mentees_detail_report') {
        return this.buildMenteesDetailReportInTx(query, q, semesterClarification, signatureProvision);
      }

      if (reportCode === 'class_mapping_report') {
        const detail = await this.buildMenteesDetailReportInTx(query, q, semesterClarification, signatureProvision);
        const classMap = new Map<string, any>();

        for (const r of detail.rows) {
          const key = `${r.program_code}|${r.semester_name}|${r.section_name}`;
          if (!classMap.has(key)) {
            classMap.set(key, {
              class_key: key,
              department_name: r.department_name,
              program_code: r.program_code,
              program_name: r.program_name,
              semester_name: r.semester_name,
              section_id: r.section_id,
              section_name: r.section_name,
              total_students: 0,
              mapped_students: 0,
              unmapped_students: 0,
              mentors_map: new Map<string, { mentor_code: string; mentor_name: string; mentees_count: number }>(),
              students: [] as any[],
            });
          }
          const grp = classMap.get(key)!;
          grp.total_students++;
          if (r.assignment_visibility === 'Assigned (Active)') {
            grp.mapped_students++;
            const mKey = String(r.mentor_id);
            if (!grp.mentors_map.has(mKey)) {
              grp.mentors_map.set(mKey, {
                mentor_code: r.mentor_code,
                mentor_name: r.mentor_name,
                mentees_count: 0,
              });
            }
            grp.mentors_map.get(mKey)!.mentees_count++;
          } else {
            grp.unmapped_students++;
          }
          grp.students.push(r);
        }

        const classRows = Array.from(classMap.values()).map((g) => {
          const mentorsList = Array.from(g.mentors_map.values());
          return {
            class_key: g.class_key,
            department_name: g.department_name,
            program_code: g.program_code,
            program_name: g.program_name,
            semester_name: g.semester_name,
            section_id: g.section_id,
            section_name: g.section_name,
            total_students: g.total_students,
            mapped_students: g.mapped_students,
            unmapped_students: g.unmapped_students,
            mapping_coverage_pct:
              g.total_students > 0 ? ((g.mapped_students / g.total_students) * 100).toFixed(2) : '0.00',
            mentors_count: mentorsList.length,
            mentors_summary:
              mentorsList.map((m: any) => `${m.mentor_name} (${m.mentees_count})`).join('; ') || 'No Mentor Mapped',
            mentors: mentorsList,
            students: g.students,
          };
        });

        return {
          report_code: 'class_mapping_report',
          title: 'Class-wise Mentor Mapping Report – Mentees Detail Report',
          semester_filtering_clarification: semesterClarification,
          signature_provision: signatureProvision,
          summary: {
            total_classes: classRows.length,
            total_students: detail.summary.total_students,
            mapped_students: detail.summary.assigned_active_count,
            unmapped_students: detail.summary.total_students - detail.summary.assigned_active_count,
          },
          rows: classRows,
        };
      }

      throw new HttpException(
        {
          title: 'Unknown Report Code',
          code: 'REPORT_NOT_FOUND',
          message: `Mentoring report '${reportCode}' is not registered`,
        },
        HttpStatus.NOT_FOUND
      );
    });
  }

  async exportReportCsv(reportCode: string, q: Record<string, any> = {}, user?: any): Promise<string> {
    const rep = await this.runReport(reportCode, q);
    await this.tenantDb.execute(async ({ query }) => {
      const actor = await this.core.resolveActorInTx(query, user);
      await query(
        `INSERT INTO export_job (module_code, report_code, format, filters, status, created_by)
         VALUES ('mentoring', $1, 'csv', $2::jsonb, 'done', $3)`,
        [reportCode, JSON.stringify(q || {}), actor.userId]
      );
    });

    if (reportCode === 'meetings_report') {
      const lines = [
        'meeting_id,held_date,mentor_code,mentor_name,department,semester,agenda,attendance_summary,mentee_attendance_details,attachments,mentor_replies',
      ];
      for (const r of rep.rows) {
        const attDetail = (r.mentee_attendance || [])
          .map((a: any) => `${a.admission_no} ${a.student_name}: ${a.attendance_status}`)
          .join(' | ');
        const filesDetail = (r.attachments || []).map((f: any) => f.file_name).join(' | ');
        const repliesDetail = (r.responses || [])
          .filter((x: any) => x.mentor_reply)
          .map((x: any) => `${x.admission_no}: ${x.mentor_reply}`)
          .join(' | ');
        lines.push(
          [
            this.core.escapeCsv(r.id),
            this.core.escapeCsv(r.held_at_ddmmyyyy),
            this.core.escapeCsv(r.mentor_code),
            this.core.escapeCsv(r.mentor_name),
            this.core.escapeCsv(r.department_name),
            this.core.escapeCsv(r.semester_name),
            this.core.escapeCsv(r.agenda),
            this.core.escapeCsv(r.attendance_summary),
            this.core.escapeCsv(attDetail),
            this.core.escapeCsv(filesDetail),
            this.core.escapeCsv(repliesDetail),
          ].join(',')
        );
      }
      return lines.join('\n');
    }

    if (reportCode === 'mentor_count_report') {
      const lines = [
        'mentor_code,mentor_name,department,designation,active_mentees,inactive_mentees,total_mentees,meetings_held,attendance_pct,pending_transfers',
      ];
      for (const r of rep.rows) {
        lines.push(
          [
            this.core.escapeCsv(r.mentor_code),
            this.core.escapeCsv(r.mentor_name),
            this.core.escapeCsv(r.department_name),
            this.core.escapeCsv(r.designation),
            this.core.escapeCsv(r.active_mentees),
            this.core.escapeCsv(r.inactive_mentees),
            this.core.escapeCsv(r.total_mentees),
            this.core.escapeCsv(r.meetings_held),
            this.core.escapeCsv(r.attendance_pct),
            this.core.escapeCsv(r.pending_transfers),
          ].join(',')
        );
      }
      return lines.join('\n');
    }

    if (reportCode === 'mentees_detail_report') {
      const lines = [
        'serial_no,admission_no,roll_no,student_name,program_code,semester,section_name,assignment_visibility,mentor_code,mentor_name,from_date,to_date,attended_meetings,total_meetings',
      ];
      for (const r of rep.rows) {
        lines.push(
          [
            this.core.escapeCsv(r.serial_no ?? ''),
            this.core.escapeCsv(r.admission_no),
            this.core.escapeCsv(r.roll_no ?? ''),
            this.core.escapeCsv(r.student_name),
            this.core.escapeCsv(r.program_code),
            this.core.escapeCsv(r.semester_name),
            this.core.escapeCsv(r.section_name),
            this.core.escapeCsv(r.assignment_visibility),
            this.core.escapeCsv(r.mentor_code),
            this.core.escapeCsv(r.mentor_name),
            this.core.escapeCsv(r.from_date_ddmmyyyy),
            this.core.escapeCsv(r.to_date_ddmmyyyy),
            this.core.escapeCsv(r.attended_meetings),
            this.core.escapeCsv(r.total_meetings),
          ].join(',')
        );
      }
      return lines.join('\n');
    }

    const lines = [
      'department,program_code,semester,section_name,total_students,mapped_students,unmapped_students,mapping_coverage_pct,mentors_summary',
    ];
    for (const r of rep.rows) {
      lines.push(
        [
          this.core.escapeCsv(r.department_name),
          this.core.escapeCsv(r.program_code),
          this.core.escapeCsv(r.semester_name),
          this.core.escapeCsv(r.section_name),
          this.core.escapeCsv(r.total_students),
          this.core.escapeCsv(r.mapped_students),
          this.core.escapeCsv(r.unmapped_students),
          this.core.escapeCsv(r.mapping_coverage_pct),
          this.core.escapeCsv(r.mentors_summary),
        ].join(',')
      );
    }
    return lines.join('\n');
  }

  // =========================================================================
  // 3. EDITABLE DOCUMENT_TEMPLATE PDF PRINT & MULTI-LINE MENTOR REPLY RENDER
  // =========================================================================

  private escapeHtml(raw: unknown): string {
    return String(raw ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /**
   * Preserves multi-line mentor replies across both HTML preview and PDF worker line extraction
   * ("Multi-line Mentor Reply Display in Mentee Meeting Print").
   */
  private formatMultilineHtml(text?: string | null): string {
    if (!text) return '<em>No reply recorded</em>';
    return String(text)
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((line) => `<div style="margin:2px 0;white-space:pre-wrap;">${this.escapeHtml(line)}</div>`)
      .join('');
  }

  private buildPdfBuffer(renderedHtml: string, orientation = 'portrait'): Buffer {
    const plainText = (renderedHtml || '')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<\/(tr|p|div|h1|h2|h3|h4|li|header|footer)>/gi, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/[ \t]+/g, ' ')
      .replace(/[()\\]/g, '')
      .trim();

    const rawLines = (plainText || 'Campus ERP Mentoring Document')
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);
    const width = orientation === 'landscape' ? 115 : 85;
    const wrapped: string[] = [];
    for (const rl of rawLines) {
      if (rl.length <= width) wrapped.push(rl);
      else {
        for (let p = 0; p < rl.length; p += width) wrapped.push(rl.slice(p, p + width));
      }
    }

    const ops = ['BT /F1 9 Tf 12 TL 36 780 Td'];
    wrapped.forEach((ln, idx) => {
      ops.push(idx === 0 ? `(${ln}) Tj` : `T* (${ln}) Tj`);
    });
    ops.push('ET');
    const streamContent = ops.join('\n');

    const pdfString = [
      '%PDF-1.4',
      '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
      '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
      `3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${
        orientation === 'landscape' ? '842 595' : '595 842'
      }] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj`,
      `4 0 obj << /Length ${Buffer.byteLength(streamContent, 'utf8')} >> stream\n${streamContent}\nendstream endobj`,
      '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
      'xref',
      '0 6',
      '0000000000 65535 f ',
      'trailer << /Root 1 0 R /Size 6 >>',
      'startxref',
      '0',
      '%%EOF',
    ].join('\n');
    return Buffer.from(pdfString, 'utf8');
  }

  async printDocument(dto: PrintMentoringDocumentDto, user?: any) {
    let reportTitle = 'Mentoring Report';
    let mentorName = 'Faculty Mentor';
    let contentHtml = '';

    if (dto.kind === 'meeting_print') {
      if (!dto.meeting_id) {
        throw new HttpException(
          { title: 'Meeting Required', code: 'MEETING_REQUIRED', message: 'meeting_id is required for meeting_print' },
          HttpStatus.BAD_REQUEST
        );
      }
      const meeting = await this.core.getMeeting(String(dto.meeting_id));
      reportTitle = `Mentee Meeting Minutes & Questionnaire Record (#${meeting.id})`;
      mentorName = meeting.mentor_name;

      const participantsFilter = dto.student_id
        ? meeting.participants.filter((p: any) => String(p.student_id) === String(dto.student_id))
        : meeting.participants;
      const responsesFilter = dto.student_id
        ? meeting.responses.filter((r: any) => String(r.student_id) === String(dto.student_id))
        : meeting.responses;

      const attRows = participantsFilter
        .map(
          (p: any) =>
            `<tr><td>${this.escapeHtml(p.serial_no ?? '-')}</td><td>${this.escapeHtml(p.admission_no)}</td><td>${this.escapeHtml(p.student_name)}</td><td>${p.attended ? 'Present' : 'Absent'}</td><td>${this.escapeHtml(p.mentee_feedback ?? '-')}</td></tr>`
        )
        .join('');

      const respBlocks = responsesFilter
        .map(
          (r: any) =>
            `<div style="border:1px solid #D5DBD7;padding:10px;margin:8px 0;">
               <div><strong>Mentee:</strong> ${this.escapeHtml(r.student_name)} (${this.escapeHtml(r.admission_no)})</div>
               <div><strong>Question:</strong> ${this.escapeHtml(r.question_body)}</div>
               <div><strong>Mentee Response:</strong> ${this.escapeHtml(r.response ?? '-')}</div>
               <div><strong>Mentor Reply:</strong> ${this.formatMultilineHtml(r.mentor_reply)}</div>
             </div>`
        )
        .join('');

      contentHtml = `
        <div>
          <p><strong>Agenda:</strong> ${this.escapeHtml(meeting.agenda)}</p>
          <p><strong>Held On:</strong> ${this.escapeHtml(meeting.held_at_ddmmyyyy)} | <strong>Mentor:</strong> ${this.escapeHtml(meeting.mentor_name)} (${this.escapeHtml(meeting.mentor_code)})</p>
          <div><strong>Meeting Remarks:</strong> ${this.formatMultilineHtml(meeting.remarks)}</div>
          <h3>Mentee Attendance Status</h3>
          <table border="1" cellpadding="6" cellspacing="0" width="100%">
            <thead><tr><th>Serial No</th><th>Admission No</th><th>Mentee Name</th><th>Attendance Status</th><th>Mentee Feedback</th></tr></thead>
            <tbody>${attRows || '<tr><td colspan="5">No participants</td></tr>'}</tbody>
          </table>
          <h3>Questionnaire Responses &amp; Multi-line Mentor Replies</h3>
          ${respBlocks || '<p>No questionnaire responses recorded.</p>'}
        </div>
      `;
    } else if (dto.kind === 'mentee_360_dossier' || dto.kind === 'consent_declaration') {
      if (!dto.student_id) {
        throw new HttpException(
          { title: 'Student Required', code: 'STUDENT_REQUIRED', message: 'student_id is required' },
          HttpStatus.BAD_REQUEST
        );
      }
      const view = await this.getMentee360View(String(dto.student_id));
      mentorName = view.mentoring.current_mentor?.mentor_name || 'Faculty Mentor';
      if (dto.kind === 'consent_declaration') {
        reportTitle = `Student Consent & Declaration Form — ${view.profile.full_name} (${view.profile.admission_no})`;
        const stmt =
          view.consent_declaration?.data?.declaration_statement ||
          'Student admission and mentoring consent declaration.';
        contentHtml = `
          <div>
            <p><strong>Student Name:</strong> ${this.escapeHtml(view.profile.full_name)} | <strong>Admission No:</strong> ${this.escapeHtml(view.profile.admission_no)} | <strong>Serial No:</strong> ${this.escapeHtml(view.profile.serial_no ?? '-')}</p>
            <p><strong>Program:</strong> ${this.escapeHtml(view.profile.program_name ?? '-')} | <strong>Class/Section:</strong> ${this.escapeHtml(view.profile.section_name ?? '-')}</p>
            <p><strong>Declaration:</strong> ${this.escapeHtml(stmt)}</p>
          </div>
        `;
      } else {
        reportTitle = `360-Degree Mentee Academic & Wellbeing Dossier — ${view.profile.full_name}`;
        contentHtml = `
          <div>
            <p><strong>Mentee:</strong> ${this.escapeHtml(view.profile.full_name)} (${this.escapeHtml(view.profile.admission_no)}) | <strong>Serial No:</strong> ${this.escapeHtml(view.profile.serial_no ?? '-')}</p>
            <p><strong>Program / Section:</strong> ${this.escapeHtml(view.profile.program_name ?? '-')} / ${this.escapeHtml(view.profile.section_name ?? '-')}</p>
            <p><strong>Current Mentor:</strong> ${this.escapeHtml(mentorName)} | <strong>Meetings Attended:</strong> ${view.mentoring.summary.attended_meetings} / ${view.mentoring.summary.total_meetings}</p>
            <p><strong>Previous Mentors Count:</strong> ${view.mentoring.summary.previous_mentors_count}</p>
          </div>
        `;
      }
    } else if (dto.kind === 'my_mentees_roster') {
      const roster = await this.core.listAssignments({
        ...(dto.filters || {}),
        ...(dto.mentor_id ? { mentor_id: dto.mentor_id } : {}),
        limit: 250,
      });
      reportTitle = 'My Mentees Roster (Ordered by Admission Serial Number)';
      mentorName = roster.data[0]?.mentor_name || 'Faculty Mentor';
      const trs = roster.data
        .map(
          (r: any) =>
            `<tr><td>${this.escapeHtml(r.serial_no ?? '-')}</td><td>${this.escapeHtml(r.admission_no)}</td><td>${this.escapeHtml(r.student_name)}</td><td>${this.escapeHtml(r.section_name ?? '-')}</td><td>${this.escapeHtml(r.from_date_ddmmyyyy)} - ${this.escapeHtml(r.to_date_ddmmyyyy)}</td><td>${r.is_active ? 'Active' : 'Inactive'}</td></tr>`
        )
        .join('');
      contentHtml = `<table border="1" cellpadding="6" cellspacing="0" width="100%"><thead><tr><th>Serial No</th><th>Admission No</th><th>Student Name</th><th>Class</th><th>Duration</th><th>Status</th></tr></thead><tbody>${trs}</tbody></table>`;
    } else {
      const rep = await this.runReport(dto.kind, dto.filters || {});
      reportTitle = rep.title;
      if (dto.kind === 'meetings_report') {
        const blocks = rep.rows
          .map((r: any) => {
            const attTxt = (r.mentee_attendance || [])
              .map((a: any) => `${this.escapeHtml(a.student_name)} (${a.attendance_status})`)
              .join(', ');
            const repliesHtml = (r.responses || [])
              .map(
                (resp: any) =>
                  `<div><strong>${this.escapeHtml(resp.student_name)} - ${this.escapeHtml(resp.question_body)}:</strong> ${this.formatMultilineHtml(resp.mentor_reply)}</div>`
              )
              .join('');
            return `<div style="border-bottom:1px solid #D5DBD7;padding:8px 0;">
              <div><strong>${this.escapeHtml(r.held_at_ddmmyyyy)} — ${this.escapeHtml(r.agenda)}</strong> | Mentor: ${this.escapeHtml(r.mentor_name)} | ${this.escapeHtml(r.attendance_summary)}</div>
              <div>Attendance: ${attTxt || 'None'}</div>
              ${repliesHtml}
            </div>`;
          })
          .join('');
        contentHtml = `<div>${blocks || '<p>No meetings match filters.</p>'}</div>`;
      } else {
        contentHtml = `<div><p>Total Records: ${rep.rows.length}</p></div>`;
      }
    }

    return this.tenantDb.execute(async ({ query }) => {
      const actor = await this.core.resolveActorInTx(query, user);
      const settings = await this.core.getSettingsInTx(query);
      const instRes = await query(`SELECT id::text, code, name FROM institution LIMIT 1`);
      const inst = instRes.rows[0] || { id: '1', code: 'CAMPUS', name: 'Campus ERP College' };

      // Resolve editable document_template
      let tmpl: any = null;
      if (dto.template_id) {
        const tRes = await query(
          `SELECT * FROM document_template WHERE id = $1 AND module_code = 'mentoring'`,
          [Number(dto.template_id)]
        );
        tmpl = tRes.rows[0] || null;
      }
      if (!tmpl) {
        const tRes = await query(
          `SELECT * FROM document_template
           WHERE module_code = 'mentoring' AND is_active = true
           ORDER BY is_default DESC, id ASC LIMIT 1`
        );
        tmpl = tRes.rows[0] || null;
      }

      const orientation = tmpl?.orientation || 'portrait';
      const headerTemplate = tmpl?.layout?.header_html ?? settings.custom_header_html;
      const footerTemplate = tmpl?.layout?.footer_html ?? settings.custom_footer_html;
      const bodyTemplate = tmpl?.body_html || '<div>{{content_html}}</div>';

      const signatureHtml = settings.show_mentor_signature
        ? `<div style="margin-top:28px;padding-top:14px;border-top:1px dashed #23362F;display:flex;justify-content:space-between;">
             <div><strong>${this.escapeHtml(settings.mentor_signature_label)}</strong><div>(${this.escapeHtml(mentorName)})</div></div>
             <div><strong>${this.escapeHtml(settings.hod_signature_label)}</strong></div>
             <div><strong>${this.escapeHtml(settings.principal_signature_label)}</strong></div>
           </div>`
        : '';

      const vars: Record<string, string> = {
        institute_name: inst.name,
        institute_code: inst.code,
        report_title: reportTitle,
        printed_date: this.core.formatDateDdMmYyyy(new Date()),
        mentor_name: mentorName,
        content_html: `${contentHtml}${signatureHtml}`,
        signature_html: signatureHtml,
      };

      const renderedHtml = [
        `<div style="font-family:'Public Sans',sans-serif;color:#22272B;">`,
        this.core.interpolate(headerTemplate, vars),
        this.core.interpolate(bodyTemplate, vars),
        this.core.interpolate(footerTemplate, vars),
        `</div>`,
      ].join('\n');

      const pdfBuffer = this.buildPdfBuffer(renderedHtml, orientation);
      const fileName = `mentoring_${dto.kind}_${Date.now()}.pdf`;
      const storageKey = `mentoring/prints/${fileName}`;

      const fileIns = await query(
        `INSERT INTO stored_file (storage_key, file_name, mime_type, size_bytes, uploaded_by)
         VALUES ($1, $2, 'application/pdf', $3, $4)
         RETURNING id::text`,
        [storageKey, fileName, pdfBuffer.byteLength, actor.userId]
      );
      const fileId = fileIns.rows[0].id;

      const jobIns = await query(
        `INSERT INTO export_job (module_code, report_code, format, filters, status, file_id, created_by)
         VALUES ('mentoring', $1, 'pdf', $2::jsonb, 'done', $3, $4)
         RETURNING id::text`,
        [dto.kind, JSON.stringify(dto.filters || {}), Number(fileId), actor.userId]
      );
      const exportJobId = jobIns.rows[0].id;

      await this.core.writeAuditLogInTx(
        query,
        'export_job',
        exportJobId,
        'print_pdf',
        { kind: dto.kind, file_id: fileId, template_id: tmpl?.id ? String(tmpl.id) : null },
        actor.userId
      );

      return {
        status: 'done',
        kind: dto.kind,
        report_title: reportTitle,
        template_id: tmpl?.id ? String(tmpl.id) : null,
        export_job_id: exportJobId,
        file_id: fileId,
        file_name: fileName,
        pdf_url: `/files/${storageKey}`,
        byte_length: pdfBuffer.byteLength,
        pdf_base64: pdfBuffer.toString('base64'),
        rendered_html: renderedHtml,
        worker_payload: {
          institutionId: String(inst.id),
          exportJobId,
          templateId: tmpl?.id ? String(tmpl.id) : undefined,
          reportCode: dto.kind,
          orientation,
          renderedHtml,
        },
      };
    });
  }
}
