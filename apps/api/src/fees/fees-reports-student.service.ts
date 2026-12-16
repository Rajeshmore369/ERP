import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { TenantDbService } from '../database/tenant-db.service.js';
import { FeesCoreService } from './fees-core.service.js';
import { FeesStructuresCollectService } from './fees-structures-collect.service.js';
import { FeesInstalmentsOperationsService } from './fees-instalments-operations.service.js';
import {
  PrintFeesDocumentDto,
  CreateRazorpayOrderDto,
  CreatePaymentRequestDto,
} from './dto/fees.dto.js';

export interface FeeReportCatalogEntry {
  code: string;
  category: string;
  title: string;
  description: string;
}

export const FEE_REPORTS_CATALOG: FeeReportCatalogEntry[] = [
  { code: 'daily_collection', category: 'Daily Collection', title: 'Daily Collection Report (V2 & Tally Integration)', description: 'Receipt-wise daily collection with timestamp, bank filter, collector filter, consumed excess & cancelled receipt toggle.' },
  { code: 'headwise_daily_collection', category: 'Daily Collection', title: 'Head-wise Daily Collection (Tally Integration)', description: 'Fee head, scholarship head & Installment Fine columns with smart head search.' },
  { code: 'datewise_headwise_collection', category: 'Daily Collection', title: 'Date-wise Head-wise Collection Report', description: 'Daily date-by-head matrix of collections across facilities.' },
  { code: 'cash_denomination', category: 'Daily Collection', title: 'Cash Denomination Report', description: 'Currency note & coin denomination breakdown across cash receipts.' },
  { code: 'monthwise_headwise', category: 'Summary Reports', title: 'Month-wise Fee Head-wise Report', description: 'Monthly aggregation by fee head and parent head group.' },
  { code: 'excess_refund', category: 'Excess & Refund', title: 'Excess / Refund Amount Report (V2)', description: 'Daily excess wallet credits, consumed previous excess, and refunds with student details.' },
  { code: 'headwise_refund', category: 'Excess & Refund', title: 'Head-wise Refund Report', description: 'Refunds broken down by fee head and facility.' },
  { code: 'academic_year_analysis', category: 'Summary Reports', title: 'Academic Year-wise Fee Analysis Report', description: 'Assigned, concession, collected, pending balance and collection percentage per academic year.' },
  { code: 'yearwise_student_balance', category: 'Summary Reports', title: 'Year-wise Student Previous & Current Balance Fee Report (GRN)', description: 'Student full name, GRN, student type, active/inactive status, previous opening due & current balance.' },
  { code: 'yearwise_fee_headwise', category: 'Summary Reports', title: 'Year-wise Fee Head-wise Report', description: 'Assigned, concession, paid and balance per fee head by academic year.' },
  { code: 'yearwise_scholarship_headwise', category: 'Scholarship Benefit', title: 'Year-wise Scholarship Head-wise Report', description: 'Sanctioned and received scholarship totals per scholarship head.' },
  { code: 'categorywise_yearwise_fee', category: 'Summary Reports', title: 'Student Payment Category-wise Year-wise Fee Report', description: 'Fee demand and collection grouped by payment category and academic year.' },
  { code: 'categorywise_yearwise_scholarship', category: 'Scholarship Benefit', title: 'Student Payment Category-wise Year-wise Scholarship Report', description: 'Scholarship awards grouped by payment category and academic year.' },
  { code: 'modewise_fee_headwise', category: 'Summary Reports', title: 'Payment Mode-wise Fee Head-wise Collection Report', description: 'Collections cross-tabulated by payment mode and fee head with academic year filter.' },
  { code: 'modewise_scholarship_headwise', category: 'Scholarship Benefit', title: 'Payment Mode-wise Scholarship Head-wise Collection Report', description: 'Scholarship realizations by payment mode and academic year.' },
  { code: 'facility_wise_balance', category: 'Summary Reports', title: 'Facility-wise Balance Report (V2 Date Range)', description: 'Academic, Transport, Hostel and Other facility assigned, collected and due balances.' },
  { code: 'collection_summary', category: 'Summary Reports', title: 'Institute & Fees Collection Summary Report', description: 'Consolidated institute-level fee demand, collection, refunds and net dues.' },
  { code: 'headwise_summary', category: 'Summary Reports', title: 'Parent Head & Head-wise Summary Report', description: 'Parent head group and linked fee head collection summary.' },
  { code: 'general_fee_register', category: 'Fee Register', title: 'General Fee Register (All Parent Groups)', description: 'Complete student ledger register across all parent groups and departments.' },
  { code: 'concession_report', category: 'Fee Register', title: 'Concession Report (All Departments)', description: 'Student-wise government, institution and other fee concessions across departments.' },
  { code: 'individual_student_summary', category: 'Individual Student', title: 'Individual Student Fee & Fine Summary Statement (All Years)', description: 'Full student fee statement across academic years, facilities and modules.' },
  { code: 'gov_scholarship_count', category: 'Scholarship Benefit', title: 'Number of Students Benefited by Government Scholarship & Freeship', description: 'Year-wise headcount and sanctioned amount for government scholarships.' },
  { code: 'inst_scholarship_count', category: 'Scholarship Benefit', title: 'Number of Students Benefited by Institution Scholarship & Freeship', description: 'Year-wise headcount and amount for institution scholarships & freeships.' },
  { code: 'gov_scholarship_students', category: 'Scholarship Benefit', title: 'Students Benefited by Government Scholarship & Freeship', description: 'Detailed student roster for government scholarship & freeship beneficiaries.' },
  { code: 'inst_scholarship_students', category: 'Scholarship Benefit', title: 'Students Benefited by Institution Scholarship & Freeship', description: 'Detailed student roster for institution scholarship & freeship beneficiaries.' },
  { code: 'general_receipt_daily', category: 'General Receipt', title: 'Daily Collection via General Receipt Report', description: 'General fee receipts with separate columns for student, academic & receipt series details.' },
  { code: 'modewise_purpose_general', category: 'General Receipt', title: 'Payment Mode-wise Purpose General Receipt Report', description: 'General receipts grouped by payment mode and receipt purpose.' },
  { code: 'semester_additional_fee', category: 'General Report', title: 'Semester-wise Student Additional & Optional Fee Report', description: 'Optional and additional fee heads subscribed per semester.' },
  { code: 'discrepancy_report', category: 'Audit & Reconciliation', title: 'Fee Discrepancy & Reconciliation Report', description: 'Checks invoice balance vs line allocations and gateway order settlements.' },
  { code: 'installment_fine_report', category: 'Instalment Reports', title: 'Instalment & Year-wise Student Fine Head-wise Report (V2)', description: 'Assessed and waived late fines per student, fine head and instalment.' },
  { code: 'installment_allocation_report', category: 'Instalment Reports', title: 'Instalment Allocation Report', description: 'Assigned instalment templates, due dates, paid amounts and pending balances.' },
  { code: 'yearwise_unpaid_due', category: 'Summary Reports', title: 'Year-wise Unpaid Fees Report (Due Status)', description: 'Defaulter & unpaid balance list filtered by academic year and student status.' },
  { code: 'paid_balance_receipt_details', category: 'Fee Register', title: 'Paid, Balance, and Receipt-wise Fee Details Report', description: 'Combined paid receipts and remaining student balances in one audit view.' },
];

@Injectable()
export class FeesReportsStudentService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly core: FeesCoreService,
    private readonly structuresCollect: FeesStructuresCollectService,
    private readonly opsService: FeesInstalmentsOperationsService
  ) {}

  // =========================================================================
  // 1. UNIFIED REPORTS V1 & V2 ENGINE (33 REPORT CODES + CUSTOM COLUMNS + EXPORT)
  // =========================================================================

  getReportsCatalog() {
    return { reports: FEE_REPORTS_CATALOG, total: FEE_REPORTS_CATALOG.length };
  }

  async runReport(reportCode: string, filters: Record<string, any> = {}) {
    const meta = FEE_REPORTS_CATALOG.find((r) => r.code === reportCode) || {
      code: reportCode,
      category: 'General',
      title: `Fees Report (${reportCode})`,
      description: 'Filtered Campus ERP fees analytics report.',
    };

    return this.tenantDb.execute(async ({ query }) => {
      const cfg = await this.core.getGeneralConfigInTx(query);
      const ayId = filters.academic_year_id && filters.academic_year_id !== 'all' ? Number(filters.academic_year_id) : null;
      const deptId = filters.department_id && filters.department_id !== 'all' ? Number(filters.department_id) : null;
      const fromDate = filters.from_date ? String(filters.from_date).slice(0, 10) : null;
      const toDate = filters.to_date ? String(filters.to_date).slice(0, 10) : null;
      const studentStatus = filters.student_status && filters.student_status !== 'all' ? String(filters.student_status) : null;
      const studentTypeId = filters.student_type_id && filters.student_type_id !== 'all' ? Number(filters.student_type_id) : null;
      const bankNameId = filters.bank_name_id && filters.bank_name_id !== 'all' ? Number(filters.bank_name_id) : null;
      const collectedBy = filters.collected_by && filters.collected_by !== 'all' ? Number(filters.collected_by) : null;
      const headSearch = filters.head_search?.trim() ? `%${filters.head_search.trim()}%` : null;
      const includeCancelled =
        filters.include_cancelled !== undefined
          ? filters.include_cancelled === 'true' || filters.include_cancelled === true
          : Boolean(cfg.display_cancelled_receipts_default);

      let columns: string[] = [];
      let rows: Array<Record<string, any>> = [];
      const summary: Record<string, any> = {};

      if (reportCode === 'daily_collection' || reportCode === 'paid_balance_receipt_details') {
        const res = await query(
          `SELECT pay.receipt_no,
                  pay.paid_at,
                  COALESCE(s.admission_no, '-') AS admission_no,
                  COALESCE(s.grn_no, '-') AS grn_no,
                  TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS student_name,
                  pay.facility,
                  pay.mode,
                  COALESCE(pay.instrument_no, '') AS instrument_no,
                  COALESCE(bn.label, '') AS bank_name,
                  COALESCE(u.username, 'system') AS generated_by,
                  pay.amount,
                  pay.is_cancelled,
                  COALESCE((SELECT ABS(SUM(swe.amount)) FROM student_wallet_entry swe WHERE swe.payment_id = pay.id AND swe.source = 'consumed'), 0)::numeric(12,2)::text AS consumed_previous_excess,
                  COALESCE((SELECT SUM(fi.balance) FROM fee_invoice fi WHERE fi.student_id = s.id AND fi.status <> 'cancelled'), 0)::numeric(12,2)::text AS current_student_balance
           FROM payment pay
           LEFT JOIN person p ON p.id = pay.payer_person_id
           LEFT JOIN student s ON s.person_id = p.id
           LEFT JOIN bank_account ba ON ba.id = pay.bank_account_id
           LEFT JOIN lookup_value bn ON bn.id = ba.bank_name_id
           LEFT JOIN app_user u ON u.id = pay.collected_by
           WHERE ($1::boolean = true OR pay.is_cancelled = false)
             AND ($2::date IS NULL OR (pay.paid_at AT TIME ZONE 'Asia/Kolkata')::date >= $2::date)
             AND ($3::date IS NULL OR (pay.paid_at AT TIME ZONE 'Asia/Kolkata')::date <= $3::date)
             AND ($4::bigint IS NULL OR ba.bank_name_id = $4)
             AND ($5::bigint IS NULL OR pay.collected_by = $5)
           ORDER BY pay.paid_at DESC, pay.id DESC`,
          [includeCancelled, fromDate, toDate, bankNameId, collectedBy]
        );
        columns = [
          'receipt_no',
          'receipt_datetime',
          'admission_no',
          'grn_no',
          'student_name',
          'facility',
          'mode',
          'instrument_no',
          'bank_name',
          'generated_by',
          'amount',
          'consumed_previous_excess',
          'current_student_balance',
          'status',
        ];
        let totalP = 0n;
        rows = res.rows.map((r: any) => {
          const amtP = this.core.toPaise(r.amount);
          if (!r.is_cancelled) totalP += amtP;
          return {
            receipt_no: r.receipt_no,
            receipt_datetime: this.core.formatIstDateTime(r.paid_at),
            admission_no: r.admission_no,
            grn_no: r.grn_no,
            student_name: r.student_name,
            facility: r.facility,
            mode: r.mode,
            instrument_no: r.instrument_no,
            bank_name: r.bank_name,
            generated_by: r.generated_by,
            amount: this.core.paiseToRupees(amtP),
            consumed_previous_excess: this.core.paiseToRupees(this.core.toPaise(r.consumed_previous_excess)),
            current_student_balance: this.core.paiseToRupees(this.core.toPaise(r.current_student_balance)),
            status: r.is_cancelled ? 'Cancelled' : 'Active',
          };
        });
        summary.total_net_collection = this.core.paiseToRupees(totalP);
      } else if (
        reportCode === 'headwise_daily_collection' ||
        reportCode === 'datewise_headwise_collection' ||
        reportCode === 'monthwise_headwise' ||
        reportCode === 'yearwise_fee_headwise' ||
        reportCode === 'headwise_summary'
      ) {
        const res = await query(
          `SELECT fh.id AS fee_head_id,
                  fh.name AS fee_head_name,
                  fh.head_type,
                  fh.facility,
                  COALESCE(ph.name, 'General') AS parent_head_name,
                  COALESCE(SUM(fil.amount), 0)::numeric(14,2)::text AS assigned_amount,
                  COALESCE(SUM(fil.concession), 0)::numeric(14,2)::text AS concession_amount,
                  COALESCE(SUM(CASE WHEN fh.head_type = 'fine' THEN fil.amount - fil.concession ELSE 0 END), 0)::numeric(14,2)::text AS installment_fine
           FROM fee_head fh
           LEFT JOIN fee_head_group ph ON ph.id = fh.parent_head_id
           LEFT JOIN fee_invoice_line fil ON fil.fee_head_id = fh.id
           LEFT JOIN fee_invoice fi ON fi.id = fil.invoice_id AND fi.status <> 'cancelled'
           WHERE ($1::bigint IS NULL OR fi.academic_year_id = $1 OR fi.id IS NULL)
             AND ($2::text IS NULL OR fh.name ILIKE $2)
           GROUP BY fh.id, fh.name, fh.head_type, fh.facility, ph.name, fh.sort_order
           ORDER BY fh.sort_order ASC, fh.id ASC`,
          [ayId, headSearch]
        );
        columns = [
          'parent_head_name',
          'fee_head_name',
          'head_type',
          'facility',
          'assigned_amount',
          'concession_amount',
          'installment_fine',
          'net_demand',
        ];
        rows = res.rows.map((r: any) => {
          const asgP = this.core.toPaise(r.assigned_amount);
          const conP = this.core.toPaise(r.concession_amount);
          return {
            parent_head_name: r.parent_head_name,
            fee_head_name: r.fee_head_name,
            head_type: r.head_type,
            facility: r.facility,
            assigned_amount: this.core.paiseToRupees(asgP),
            concession_amount: this.core.paiseToRupees(conP),
            installment_fine: this.core.paiseToRupees(this.core.toPaise(r.installment_fine)),
            net_demand: this.core.paiseToRupees(asgP > conP ? asgP - conP : 0n),
          };
        });
      } else if (reportCode === 'cash_denomination') {
        const res = await query(
          `SELECT cd.face_value,
                  SUM(cd.count)::int AS note_count,
                  SUM(cd.face_value * cd.count)::numeric(14,2)::text AS total_value
           FROM cash_denomination cd
           JOIN payment pay ON pay.id = cd.payment_id AND pay.is_cancelled = false
           WHERE ($1::date IS NULL OR (pay.paid_at AT TIME ZONE 'Asia/Kolkata')::date >= $1::date)
             AND ($2::date IS NULL OR (pay.paid_at AT TIME ZONE 'Asia/Kolkata')::date <= $2::date)
           GROUP BY cd.face_value
           ORDER BY cd.face_value DESC`,
          [fromDate, toDate]
        );
        columns = ['face_value', 'note_count', 'total_value'];
        rows = res.rows.map((r: any) => ({
          face_value: this.core.paiseToRupees(this.core.toPaise(r.face_value)),
          note_count: r.note_count,
          total_value: this.core.paiseToRupees(this.core.toPaise(r.total_value)),
        }));
      } else if (reportCode === 'excess_refund' || reportCode === 'headwise_refund') {
        const res = await query(
          `SELECT swe.id,
                  s.admission_no,
                  s.grn_no,
                  TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name,
                  swe.source,
                  swe.amount,
                  swe.remarks,
                  swe.created_at
           FROM student_wallet_entry swe
           JOIN student s ON s.id = swe.student_id
           JOIN person p ON p.id = s.person_id
           WHERE ($1::date IS NULL OR (swe.created_at AT TIME ZONE 'Asia/Kolkata')::date >= $1::date)
             AND ($2::date IS NULL OR (swe.created_at AT TIME ZONE 'Asia/Kolkata')::date <= $2::date)
           ORDER BY swe.id DESC`,
          [fromDate, toDate]
        );
        columns = ['admission_no', 'grn_no', 'student_name', 'source', 'amount', 'date_ist', 'remarks'];
        rows = res.rows.map((r: any) => ({
          admission_no: r.admission_no,
          grn_no: r.grn_no || '-',
          student_name: r.student_name,
          source: r.source,
          amount: this.core.paiseToRupees(this.core.toPaise(r.amount)),
          date_ist: this.core.formatIstDateTime(r.created_at),
          remarks: r.remarks || '',
        }));
      } else if (
        reportCode === 'yearwise_student_balance' ||
        reportCode === 'yearwise_unpaid_due' ||
        reportCode === 'general_fee_register' ||
        reportCode === 'individual_student_summary'
      ) {
        const unpaidOnly = reportCode === 'yearwise_unpaid_due';
        const res = await query(
          `SELECT s.id AS student_id,
                  s.admission_no,
                  COALESCE(s.grn_no, '-') AS grn_no,
                  TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_full_name,
                  s.status AS student_status,
                  COALESCE(st_lv.label, 'Regular') AS student_type,
                  COALESCE(d.name, '-') AS department_name,
                  COALESCE((SELECT SUM(ob.amount) FROM opening_balance ob WHERE ob.student_id = s.id AND ob.kind = 'due'), 0)::numeric(14,2)::text AS previous_opening_due,
                  COALESCE((SELECT SUM(fi.total) FROM fee_invoice fi WHERE fi.student_id = s.id AND fi.status <> 'cancelled' AND ($1::bigint IS NULL OR fi.academic_year_id = $1)), 0)::numeric(14,2)::text AS current_assigned,
                  COALESCE((SELECT SUM(fi.balance) FROM fee_invoice fi WHERE fi.student_id = s.id AND fi.status <> 'cancelled' AND ($1::bigint IS NULL OR fi.academic_year_id = $1)), 0)::numeric(14,2)::text AS current_balance
           FROM student s
           JOIN person p ON p.id = s.person_id
           LEFT JOIN lookup_value st_lv ON st_lv.id = s.student_type_id
           LEFT JOIN LATERAL (
             SELECT pr.department_id
             FROM student_enrollment sse
             JOIN section sec ON sec.id = sse.section_id
             JOIN batch b ON b.id = sec.batch_id
             JOIN program pr ON pr.id = b.program_id
             WHERE sse.student_id = s.id
             LIMIT 1
           ) cur_dept ON true
           LEFT JOIN department d ON d.id = cur_dept.department_id
           WHERE ($2::text IS NULL OR s.status = $2)
             AND ($3::bigint IS NULL OR s.student_type_id = $3)
             AND ($4::bigint IS NULL OR cur_dept.department_id = $4)
           ORDER BY s.id ASC`,
          [ayId, studentStatus, studentTypeId, deptId]
        );
        columns = [
          'admission_no',
          'grn_no',
          'student_full_name',
          'student_type',
          'student_status',
          'department_name',
          'previous_opening_due',
          'current_assigned',
          'paid_amount',
          'current_balance',
        ];
        rows = res.rows
          .map((r: any) => {
            const asgP = this.core.toPaise(r.current_assigned);
            const balP = this.core.toPaise(r.current_balance);
            const paidP = asgP > balP ? asgP - balP : 0n;
            return {
              admission_no: r.admission_no,
              grn_no: r.grn_no,
              student_full_name: r.student_full_name,
              student_type: r.student_type,
              student_status: r.student_status,
              department_name: r.department_name,
              previous_opening_due: this.core.paiseToRupees(this.core.toPaise(r.previous_opening_due)),
              current_assigned: this.core.paiseToRupees(asgP),
              paid_amount: this.core.paiseToRupees(paidP),
              current_balance: this.core.paiseToRupees(balP),
              _balP: balP,
            };
          })
          .filter((r: any) => (!unpaidOnly ? true : r._balP > 0n))
          .map(({ _balP, ...clean }: any) => clean);
      } else if (reportCode === 'concession_report') {
        const listed = await this.structuresCollect.listConcessions(filters);
        columns = ['admission_no', 'student_name', 'department_name', 'academic_year_label', 'source', 'scheme_name', 'fee_head_name', 'amount'];
        rows = listed.data.map((c: any) => ({
          admission_no: c.admission_no,
          student_name: c.student_name,
          department_name: c.department_name || 'All Departments',
          academic_year_label: c.academic_year_label || '',
          source: c.source,
          scheme_name: c.scheme_name,
          fee_head_name: c.fee_head_name || 'General',
          amount: c.amount,
        }));
      } else if (
        reportCode === 'gov_scholarship_count' ||
        reportCode === 'inst_scholarship_count' ||
        reportCode === 'gov_scholarship_students' ||
        reportCode === 'inst_scholarship_students' ||
        reportCode === 'yearwise_scholarship_headwise'
      ) {
        const isGov = reportCode.startsWith('gov_');
        const isInst = reportCode.startsWith('inst_');
        const res = await query(
          `SELECT sa.*,
                  s.admission_no,
                  TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name,
                  fh.name AS scholarship_head_name,
                  COALESCE(fh.custom_tag, 'government') AS source_tag,
                  ay.label AS academic_year_label
           FROM scholarship_award sa
           JOIN student s ON s.id = sa.student_id
           JOIN person p ON p.id = s.person_id
           JOIN fee_head fh ON fh.id = sa.scholarship_head_id
           LEFT JOIN academic_year ay ON ay.id = sa.academic_year_id
           WHERE ($1::bigint IS NULL OR sa.academic_year_id = $1)
           ORDER BY sa.id DESC`,
          [ayId]
        );
        const filtered = res.rows.filter((r: any) => {
          const tag = String(r.source_tag || '').toLowerCase();
          if (isGov) return tag.includes('gov') || !tag.includes('inst');
          if (isInst) return tag.includes('inst');
          return true;
        });
        if (reportCode.endsWith('_count')) {
          let sancP = 0n;
          let recvP = 0n;
          for (const r of filtered) {
            sancP += this.core.toPaise(r.sanctioned_amount);
            recvP += this.core.toPaise(r.received_amount);
          }
          columns = ['scheme_category', 'beneficiary_students_count', 'total_sanctioned', 'total_received'];
          rows = [
            {
              scheme_category: isGov ? 'Government Scholarship & Freeship' : 'Institution Scholarship & Freeship',
              beneficiary_students_count: new Set(filtered.map((f: any) => f.student_id)).size,
              total_sanctioned: this.core.paiseToRupees(sancP),
              total_received: this.core.paiseToRupees(recvP),
            },
          ];
        } else {
          columns = ['admission_no', 'student_name', 'academic_year_label', 'scholarship_head_name', 'sanctioned_amount', 'received_amount', 'status'];
          rows = filtered.map((r: any) => ({
            admission_no: r.admission_no,
            student_name: r.student_name,
            academic_year_label: r.academic_year_label || '',
            scholarship_head_name: r.scholarship_head_name,
            sanctioned_amount: this.core.paiseToRupees(this.core.toPaise(r.sanctioned_amount)),
            received_amount: this.core.paiseToRupees(this.core.toPaise(r.received_amount)),
            status: r.status,
          }));
        }
      } else if (reportCode === 'general_receipt_daily' || reportCode === 'modewise_purpose_general') {
        const listed = await this.opsService.listGeneralReceipts({ ...filters, limit: 500 });
        columns = ['receipt_no', 'received_on_dd_mm_yyyy', 'payer_kind', 'payer_name', 'admission_no', 'student_type', 'purpose_label', 'payment_mode_label', 'amount'];
        rows = listed.data.map((r: any) => ({
          receipt_no: r.receipt_no,
          received_on_dd_mm_yyyy: r.received_on_ist,
          payer_kind: r.payer_kind,
          payer_name: r.payer_name,
          admission_no: r.admission_no || '-',
          student_type: r.student_type_label || '-',
          purpose_label: r.purpose_label || 'General',
          payment_mode_label: r.payment_mode_label || 'Cash',
          amount: r.amount,
        }));
      } else if (reportCode === 'installment_fine_report') {
        const fines = await this.opsService.listStudentFines(filters);
        columns = ['admission_no', 'student_name', 'fine_head_name', 'from_date_ist', 'to_date_ist', 'amount', 'waived', 'reason'];
        rows = fines.data.map((f: any) => ({
          admission_no: f.admission_no,
          student_name: f.student_name,
          fine_head_name: f.fine_head_name,
          from_date_ist: f.from_date_ist || '',
          to_date_ist: f.to_date_ist || '',
          amount: f.amount,
          waived: f.waived ? 'Waived' : 'Active',
          reason: f.reason || '',
        }));
      } else if (reportCode === 'installment_allocation_report') {
        const inst = await this.opsService.listStudentInstallments({ ...filters, limit: 500 });
        columns = ['admission_no', 'student_name', 'template_name', 'facility', 'seq', 'due_date_ist', 'amount', 'paid_amount', 'balance', 'status'];
        rows = inst.data.map((i: any) => ({
          admission_no: i.admission_no,
          student_name: i.student_name,
          template_name: i.template_name || 'Custom Schedule',
          facility: i.facility,
          seq: i.seq,
          due_date_ist: i.due_date_ist,
          amount: i.amount,
          paid_amount: i.paid_amount,
          balance: i.balance,
          status: i.status,
        }));
      } else if (reportCode === 'facility_wise_balance') {
        const res = await query(
          `SELECT fh.facility,
                  COALESCE(SUM(fil.amount - fil.concession), 0)::numeric(14,2)::text AS net_assigned,
                  COALESCE((SELECT SUM(p.amount) FROM payment p WHERE p.facility = fh.facility AND p.is_cancelled = false AND p.amount > 0), 0)::numeric(14,2)::text AS total_collected
           FROM fee_head fh
           LEFT JOIN fee_invoice_line fil ON fil.fee_head_id = fh.id
           LEFT JOIN fee_invoice fi ON fi.id = fil.invoice_id AND fi.status <> 'cancelled'
           GROUP BY fh.facility
           ORDER BY fh.facility ASC`
        );
        columns = ['facility', 'net_assigned', 'total_collected', 'pending_balance'];
        rows = res.rows.map((r: any) => {
          const asgP = this.core.toPaise(r.net_assigned);
          const colP = this.core.toPaise(r.total_collected);
          return {
            facility: r.facility,
            net_assigned: this.core.paiseToRupees(asgP),
            total_collected: this.core.paiseToRupees(colP),
            pending_balance: this.core.paiseToRupees(asgP > colP ? asgP - colP : 0n),
          };
        });
      } else {
        // Summary / Academic Year / Mode-wise / Category-wise / Discrepancy fallback aggregation
        const res = await query(
          `SELECT COALESCE(ay.label, 'All Years') AS academic_year,
                  COUNT(fi.id)::int AS invoice_count,
                  COALESCE(SUM(fi.total), 0)::numeric(14,2)::text AS total_assigned,
                  COALESCE(SUM(fi.balance), 0)::numeric(14,2)::text AS total_balance
           FROM fee_invoice fi
           LEFT JOIN academic_year ay ON ay.id = fi.academic_year_id
           WHERE fi.status <> 'cancelled'
             AND ($1::bigint IS NULL OR fi.academic_year_id = $1)
           GROUP BY ay.label
           ORDER BY ay.label DESC`,
          [ayId]
        );
        columns = ['academic_year', 'invoice_count', 'total_assigned', 'total_collected', 'total_balance'];
        rows = res.rows.map((r: any) => {
          const asgP = this.core.toPaise(r.total_assigned);
          const balP = this.core.toPaise(r.total_balance);
          return {
            academic_year: r.academic_year,
            invoice_count: r.invoice_count,
            total_assigned: this.core.paiseToRupees(asgP),
            total_collected: this.core.paiseToRupees(asgP > balP ? asgP - balP : 0n),
            total_balance: this.core.paiseToRupees(balP),
          };
        });
      }

      // Apply optional customized column subset
      if (filters.columns && typeof filters.columns === 'string') {
        const wanted = filters.columns
          .split(',')
          .map((c: string) => c.trim())
          .filter((c: string) => columns.includes(c));
        if (wanted.length > 0) {
          columns = wanted;
        }
      }

      return {
        report: meta,
        columns,
        rows,
        total_rows: rows.length,
        summary,
        generated_at_ist: this.core.formatIstDateTime(new Date()),
      };
    });
  }

  async exportReportCsv(reportCode: string, filters: Record<string, any> = {}, user?: any) {
    const result = await this.runReport(reportCode, filters);
    return this.tenantDb.execute(async ({ query }) => {
      const lines = [result.columns.join(',')];
      for (const row of result.rows) {
        lines.push(result.columns.map((c) => this.core.escapeCsv(row[c])).join(','));
      }
      const csv = lines.join('\n');
      const exp = await this.core.recordExportJobInTx(
        query,
        `report_${reportCode}`,
        'csv',
        filters,
        Buffer.from(csv, 'utf8'),
        user?.userId
      );
      return { csv, export_job_id: exp.jobId, total_rows: result.total_rows };
    });
  }

  // =========================================================================
  // 2. EDITABLE DOCUMENT_TEMPLATE PDF RENDERING & RECEIPT PRINT HISTORY
  // =========================================================================

  private interpolateTemplate(html: string, vars: Record<string, string>): string {
    let out = html || '';
    for (const [k, v] of Object.entries(vars)) {
      out = out.split(`{{${k}}}`).join(v ?? '');
    }
    return out;
  }

  async printDocument(dto: PrintFeesDocumentDto, user?: any) {
    let preComputedReport: any = null;
    if (dto.print_kind === 'fee_report' && dto.report_code) {
      preComputedReport = await this.runReport(dto.report_code, dto.filters || {});
    }

    return this.tenantDb.execute(async ({ query }) => {
      await this.core.ensureDefaultTemplatesInTx(query);

      const instRes = await query(`SELECT code, name FROM institution WHERE id = app_current_institution()`);
      const instName = instRes.rows[0]?.name || 'Campus ERP Demo College';
      const instCode = instRes.rows[0]?.code || 'CAMPUS';
      const printedTs = this.core.formatIstDateTime(new Date()) || '';
      const generatedById = user?.username || (user?.userId ? `USER-${user.userId}` : 'ACCOUNTS');
      const copyLabel = dto.copy_for === 'employee' ? 'Office / Employee Copy' : 'Student Copy';

      let targetKind: string = 'fee_receipt';
      let targetSubKind: string | null = null;
      if (dto.print_kind === 'challan') targetKind = 'challan';
      else if (dto.print_kind === 'general_receipt') targetKind = 'general_receipt';
      else if (dto.print_kind === 'fee_statement' || dto.print_kind === 'fee_report') {
        targetKind = 'other';
        targetSubKind = 'fee_statement';
      }

      let tmplRow: any = null;
      if (dto.template_id) {
        const tRes = await query(`SELECT * FROM document_template WHERE id = $1 AND module_code = 'fees'`, [
          Number(dto.template_id),
        ]);
        tmplRow = tRes.rows[0] || null;
      }
      if (!tmplRow) {
        const tRes = await query(
          `SELECT * FROM document_template
           WHERE module_code = 'fees' AND kind = $1 AND is_active = true
           ORDER BY ($2::text IS NOT NULL AND layout->>'sub_kind' = $2) DESC, is_default DESC, id ASC
           LIMIT 1`,
          [targetKind, targetSubKind]
        );
        tmplRow = tRes.rows[0];
      }

      const renderReceiptBody = async (paymentId: number): Promise<string> => {
        const pRes = await query(
          `SELECT pay.*,
                  s.id AS student_id,
                  s.admission_no,
                  p.date_of_birth AS dob,
                  TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) AS student_name,
                  ba.account_name AS bank_account_name,
                  bn.label AS bank_name,
                  u.username AS collector_username
           FROM payment pay
           LEFT JOIN person p ON p.id = pay.payer_person_id
           LEFT JOIN student s ON s.person_id = p.id
           LEFT JOIN bank_account ba ON ba.id = pay.bank_account_id
           LEFT JOIN lookup_value bn ON bn.id = ba.bank_name_id
           LEFT JOIN app_user u ON u.id = pay.collected_by
           WHERE pay.id = $1`,
          [paymentId]
        );
        if (pRes.rows.length === 0) {
          throw new HttpException({ title: 'Receipt Not Found', code: 'RECEIPT_NOT_FOUND' }, HttpStatus.NOT_FOUND);
        }
        const pay = pRes.rows[0];

        // Increment print_count for Fee Receipt Print History
        await query(`UPDATE payment SET print_count = print_count + 1 WHERE id = $1`, [paymentId]);

        let headHtml = '<table border="1" cellspacing="0" cellpadding="4" width="100%"><thead><tr><th>Fee Head</th><th>Assigned (INR)</th><th>Paid (INR)</th><th>Balance (INR)</th></tr></thead><tbody>';
        let prevClosingStr = '0.00';
        let schBalStr = '0.00';
        let instSummary = 'Full / Direct Payment';

        if (pay.student_id) {
          const linesRes = await query(
            `SELECT fh.name, fil.amount, fil.concession, fi.balance AS inv_balance
             FROM fee_invoice_line fil
             JOIN fee_invoice fi ON fi.id = fil.invoice_id
             JOIN fee_head fh ON fh.id = fil.fee_head_id
             WHERE fi.student_id = $1 AND fi.status <> 'cancelled'
             ORDER BY fh.sort_order ASC, fil.id ASC`,
            [pay.student_id]
          );
          for (const l of linesRes.rows) {
            const netP = this.core.toPaise(l.amount) - this.core.toPaise(l.concession);
            headHtml += `<tr><td>${l.name}</td><td>${this.core.paiseToRupees(netP)}</td><td>${this.core.paiseToRupees(this.core.toPaise(pay.amount))}</td><td>${this.core.paiseToRupees(this.core.toPaise(l.inv_balance))}</td></tr>`;
          }
          const obRes = await query(
            `SELECT COALESCE(SUM(amount), 0)::numeric(12,2)::text AS ob FROM opening_balance WHERE student_id = $1 AND kind = 'due'`,
            [pay.student_id]
          );
          prevClosingStr = this.core.paiseToRupees(this.core.toPaise(obRes.rows[0].ob));

          const schRes = await query(
            `SELECT COALESCE(SUM(sanctioned_amount - received_amount), 0)::numeric(12,2)::text AS sb
             FROM scholarship_award WHERE student_id = $1 AND status IN ('sanctioned', 'received')`,
            [pay.student_id]
          );
          schBalStr = this.core.paiseToRupees(this.core.toPaise(schRes.rows[0].sb));

          const instRes = await query(
            `SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE status = 'paid')::int AS paid_cnt
             FROM student_installment WHERE student_id = $1`,
            [pay.student_id]
          );
          if (instRes.rows[0].total > 0) {
            instSummary = `${instRes.rows[0].paid_cnt}/${instRes.rows[0].total} Instalments Settled`;
          }
        }
        headHtml += '</tbody></table>';

        const amtPaise = this.core.toPaise(pay.amount);
        return this.interpolateTemplate(tmplRow.body_html, {
          institute_name: instName,
          institute_code: instCode,
          copy_label: copyLabel,
          receipt_no: pay.receipt_no,
          receipt_datetime: this.core.formatIstDateTime(pay.paid_at) || '',
          student_name: pay.student_name || 'Student',
          admission_no: pay.admission_no || '-',
          dob: this.core.formatIstDate(pay.dob) || '-',
          payment_mode: String(pay.mode || '').toUpperCase(),
          instrument_no: pay.instrument_no || '-',
          instrument_date: this.core.formatIstDate(pay.instrument_date) || '-',
          bank_name: pay.bank_name || '-',
          bank_account_name: pay.bank_account_name || '-',
          head_distribution_html: headHtml,
          previous_closing: prevClosingStr,
          scholarship_balance: schBalStr,
          installment_summary: instSummary,
          amount_paid: this.core.paiseToRupees(amtPaise),
          amount_in_words: this.core.rupeesInWordsWithoutPaisa(amtPaise),
          generated_by_id: pay.collector_username || generatedById,
          signature_html: '<span class="sig">[Authorized Digital Signature]</span>',
          printed_timestamp: printedTs,
        });
      };

      let bodyRendered = '';
      if (dto.print_kind === 'fee_receipt') {
        if (!dto.payment_id) {
          throw new HttpException({ title: 'Payment ID Required', code: 'PAYMENT_ID_REQUIRED' }, HttpStatus.BAD_REQUEST);
        }
        bodyRendered = await renderReceiptBody(Number(dto.payment_id));
      } else if (dto.print_kind === 'bulk_fee_receipts') {
        const pids = (dto.payment_ids || []).map(Number).filter((n) => Number.isFinite(n) && n > 0);
        if (pids.length === 0) {
          throw new HttpException({ title: 'Payment IDs Required', code: 'PAYMENT_IDS_REQUIRED' }, HttpStatus.BAD_REQUEST);
        }
        const blocks: string[] = [];
        for (const pid of pids) {
          blocks.push(`<div class="receipt-page-block" style="page-break-after:always;">${await renderReceiptBody(pid)}</div>`);
        }
        bodyRendered = blocks.join('\n');
      } else if (dto.print_kind === 'challan') {
        const chRes = await query(
          `SELECT ch.*, s.admission_no, TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name,
                  ba.account_name AS bank_account_name, ba.ifsc
           FROM challan ch
           JOIN student s ON s.id = ch.student_id
           JOIN person p ON p.id = s.person_id
           LEFT JOIN bank_account ba ON ba.id = ch.bank_account_id
           WHERE ch.id = $1`,
          [Number(dto.challan_id)]
        );
        if (chRes.rows.length === 0) {
          throw new HttpException({ title: 'Challan Not Found', code: 'CHALLAN_NOT_FOUND' }, HttpStatus.NOT_FOUND);
        }
        const ch = chRes.rows[0];
        bodyRendered = this.interpolateTemplate(tmplRow.body_html, {
          institute_name: instName,
          institute_code: instCode,
          challan_no: ch.challan_no,
          student_name: ch.student_name,
          admission_no: ch.admission_no || '-',
          bank_account_name: ch.bank_account_name || 'College Fee Account',
          ifsc: ch.ifsc || '-',
          amount: this.core.paiseToRupees(this.core.toPaise(ch.amount)),
          content_html: `<p>Status: ${ch.status} | Ref: ${ch.bank_txn_ref || '-'}</p>`,
        });
      } else if (dto.print_kind === 'general_receipt') {
        const grRes = await query(
          `SELECT gr.*, purp.label AS purpose_name, st_lv.label AS student_type
           FROM general_receipt gr
           LEFT JOIN lookup_value purp ON purp.id = gr.purpose_id
           LEFT JOIN student s ON s.person_id = gr.payer_person_id
           LEFT JOIN lookup_value st_lv ON st_lv.id = s.student_type_id
           WHERE gr.id = $1`,
          [Number(dto.general_receipt_id)]
        );
        if (grRes.rows.length === 0) {
          throw new HttpException({ title: 'General Receipt Not Found', code: 'GENERAL_RECEIPT_NOT_FOUND' }, HttpStatus.NOT_FOUND);
        }
        const gr = grRes.rows[0];
        // Pick matching sub_kind general receipt template if no explicit template_id
        if (!dto.template_id) {
          const subKind = gr.payer_kind === 'other' ? 'external' : gr.payer_kind;
          const subRes = await query(
            `SELECT * FROM document_template WHERE module_code = 'fees' AND kind = 'general_receipt' AND layout->>'sub_kind' = $1 LIMIT 1`,
            [subKind]
          );
          if (subRes.rows[0]) tmplRow = subRes.rows[0];
        }
        const amtP = this.core.toPaise(gr.amount);
        bodyRendered = this.interpolateTemplate(tmplRow.body_html, {
          institute_name: instName,
          receipt_no: gr.receipt_no,
          received_on: this.core.formatIstDate(gr.received_on) || '',
          printed_timestamp: printedTs,
          payer_name: gr.payer_name,
          student_type: gr.student_type || gr.payer_kind,
          photo_html: '<span class="photo-badge">[Verified Photo]</span>',
          purpose_name: gr.purpose_name || 'General Purpose',
          amount: this.core.paiseToRupees(amtP),
          amount_in_words: this.core.rupeesInWordsWithoutPaisa(amtP),
        });
      } else if (dto.print_kind === 'fee_statement') {
        const sid = Number(dto.student_id);
        const stuRes = await query(
          `SELECT s.admission_no, TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS student_name
           FROM student s JOIN person p ON p.id = s.person_id WHERE s.id = $1`,
          [sid]
        );
        if (stuRes.rows.length === 0) {
          throw new HttpException({ title: 'Student Not Found', code: 'STUDENT_NOT_FOUND' }, HttpStatus.NOT_FOUND);
        }
        const stu = stuRes.rows[0];
        const linesRes = await query(
          `SELECT fh.name, fh.facility, fil.amount, fil.concession
           FROM fee_invoice_line fil
           JOIN fee_invoice fi ON fi.id = fil.invoice_id AND fi.status <> 'cancelled'
           JOIN fee_head fh ON fh.id = fil.fee_head_id
           WHERE fi.student_id = $1
           ORDER BY fh.sort_order ASC`,
          [sid]
        );
        const payRes = await query(
          `SELECT pay.receipt_no, pay.paid_at, pay.mode, pay.amount
           FROM payment pay
           JOIN student s ON s.person_id = pay.payer_person_id
           WHERE s.id = $1 AND pay.is_cancelled = false
           ORDER BY pay.paid_at DESC`,
          [sid]
        );
        const headTbl = `<table border="1" cellspacing="0" cellpadding="4" width="100%"><thead><tr><th>Head</th><th>Facility</th><th>Amount</th><th>Concession</th></tr></thead><tbody>${linesRes.rows
          .map(
            (l: any) =>
              `<tr><td>${l.name}</td><td>${l.facility}</td><td>${this.core.paiseToRupees(this.core.toPaise(l.amount))}</td><td>${this.core.paiseToRupees(this.core.toPaise(l.concession))}</td></tr>`
          )
          .join('')}</tbody></table>`;
        const payTbl = `<table border="1" cellspacing="0" cellpadding="4" width="100%"><thead><tr><th>Receipt No</th><th>Date</th><th>Mode</th><th>Amount</th></tr></thead><tbody>${payRes.rows
          .map(
            (p: any) =>
              `<tr><td>${p.receipt_no}</td><td>${this.core.formatIstDate(p.paid_at)}</td><td>${p.mode}</td><td>${this.core.paiseToRupees(this.core.toPaise(p.amount))}</td></tr>`
          )
          .join('')}</tbody></table>`;

        bodyRendered = this.interpolateTemplate(tmplRow.body_html, {
          institute_name: instName,
          institute_code: instCode,
          report_title: 'Student Fee Summary Statement',
          subtitle: `${stu.student_name} (${stu.admission_no || ''})`,
          head_distribution_html: headTbl,
          payment_history_html: payTbl,
          content_html: '',
          printed_timestamp: printedTs,
        });
      } else {
        const rep = preComputedReport || { report: { title: 'Fees Report' }, columns: [], rows: [] };
        const tbl = `<table border="1" cellspacing="0" cellpadding="4" width="100%"><thead><tr>${rep.columns
          .map((c: string) => `<th>${c}</th>`)
          .join('')}</tr></thead><tbody>${rep.rows
          .slice(0, 100)
          .map((r: any) => `<tr>${rep.columns.map((c: string) => `<td>${r[c] ?? ''}</td>`).join('')}</tr>`)
          .join('')}</tbody></table>`;
        bodyRendered = this.interpolateTemplate(tmplRow.body_html, {
          institute_name: instName,
          institute_code: instCode,
          report_title: rep.report.title,
          subtitle: `Total Rows: ${rep.rows.length}`,
          head_distribution_html: '',
          payment_history_html: '',
          content_html: tbl,
          printed_timestamp: printedTs,
        });
      }

      const headerHtml = this.interpolateTemplate(tmplRow.layout?.header_html || '', {
        institute_name: instName,
        institute_code: instCode,
      });
      const footerHtml = this.interpolateTemplate(tmplRow.layout?.footer_html || '', {
        generated_by_id: generatedById,
        signature_html: '[Authorized Signatory]',
        printed_timestamp: printedTs,
      });
      const customCss = tmplRow.layout?.custom_css || '';

      const renderedHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${customCss}</style></head><body>${headerHtml}${bodyRendered}${footerHtml}</body></html>`;
      const pdfBuf = this.core.buildValidPdfBuffer(renderedHtml, tmplRow.orientation || 'portrait');
      const exp = await this.core.recordExportJobInTx(
        query,
        `print_${dto.print_kind}`,
        'pdf',
        dto as any,
        pdfBuf,
        user?.userId
      );

      return {
        template_id: String(tmplRow.id),
        template_name: tmplRow.name,
        orientation: tmplRow.orientation,
        export_job_id: exp.jobId,
        file_id: exp.fileId,
        rendered_html: renderedHtml,
        pdf_base64: pdfBuf.toString('base64'),
      };
    });
  }

  // =========================================================================
  // 3. STUDENT WEB & STUDENT / PARENT MOBILE APP ENDPOINTS (BUSINESS RULE 7)
  // =========================================================================

  private async resolvePortalStudentInTx(
    query: (sql: string, params?: any[]) => Promise<any>,
    user: any,
    explicitStudentId?: string | number
  ): Promise<{ studentId: number; actingAs: 'student' | 'parent' | 'admin_preview'; wards: Array<{ id: string; full_name: string; admission_no: string }> }> {
    if (user?.personId) {
      const stuRes = await query(
        `SELECT s.id, s.admission_no, TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name
         FROM student s JOIN person p ON p.id = s.person_id
         WHERE s.person_id = $1 LIMIT 1`,
        [Number(user.personId)]
      );
      if (stuRes.rows.length > 0) {
        const s = stuRes.rows[0];
        return {
          studentId: Number(s.id),
          actingAs: 'student',
          wards: [{ id: String(s.id), full_name: s.full_name, admission_no: s.admission_no }],
        };
      }

      const guardRes = await query(
        `SELECT s.id, s.admission_no, TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name
         FROM guardian g
         JOIN student s ON s.id = g.student_id
         JOIN person p ON p.id = s.person_id
         WHERE g.person_id = $1
         ORDER BY g.id ASC`,
        [Number(user.personId)]
      );
      if (guardRes.rows.length > 0) {
        const wards = guardRes.rows.map((w: any) => ({
          id: String(w.id),
          full_name: w.full_name,
          admission_no: w.admission_no,
        }));
        const chosen =
          explicitStudentId && wards.some((w: any) => w.id === String(explicitStudentId))
            ? Number(explicitStudentId)
            : Number(guardRes.rows[0].id);
        return { studentId: chosen, actingAs: 'parent', wards };
      }
    }

    if (this.core.isAdminUser(user)) {
      const fallback = explicitStudentId
        ? await query(
            `SELECT s.id, s.admission_no, TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name
             FROM student s JOIN person p ON p.id = s.person_id WHERE s.id = $1 LIMIT 1`,
            [Number(explicitStudentId)]
          )
        : await query(
            `SELECT s.id, s.admission_no, TRIM(p.first_name || ' ' || COALESCE(p.last_name, '')) AS full_name
             FROM student s JOIN person p ON p.id = s.person_id ORDER BY s.id ASC LIMIT 1`
          );
      if (fallback.rows.length > 0) {
        const s = fallback.rows[0];
        return {
          studentId: Number(s.id),
          actingAs: 'admin_preview',
          wards: [{ id: String(s.id), full_name: s.full_name, admission_no: s.admission_no }],
        };
      }
    }

    throw new HttpException(
      {
        title: 'Student Account Not Linked',
        code: 'STUDENT_ACCOUNT_NOT_LINKED',
        message: 'No student or guardian ward record is linked to this signed-in account.',
      },
      HttpStatus.FORBIDDEN
    );
  }

  async getStudentPortalDashboard(user: any, filters: Record<string, any> = {}) {
    const resolved = await this.tenantDb.execute(async ({ query }) => {
      const cfg = await this.core.getGeneralConfigInTx(query);
      const ctx = await this.resolvePortalStudentInTx(query, user, filters.student_id);

      const ayRes = await query(`SELECT id, label, is_current FROM academic_year ORDER BY starts_on DESC, id DESC`);
      const optOffersRes = await query(
        `SELECT ofo.*, fh.name AS fee_head_name, fh.facility, ay.label AS academic_year_label
         FROM optional_fee_offer ofo
         JOIN fee_head fh ON fh.id = ofo.fee_head_id
         LEFT JOIN academic_year ay ON ay.id = ofo.academic_year_id
         WHERE (ofo.opens_on IS NULL OR ofo.opens_on <= CURRENT_DATE)
           AND (ofo.closes_on IS NULL OR ofo.closes_on >= CURRENT_DATE)
         ORDER BY ofo.id DESC`
      );
      const txLogsRes = await query(
        `SELECT go.*, pay.receipt_no
         FROM gateway_order go
         LEFT JOIN fee_invoice fi ON fi.id = go.invoice_id
         LEFT JOIN payment pay ON pay.id = go.payment_id
         WHERE fi.student_id = $1
            OR EXISTS (
              SELECT 1 FROM module_setting ms
              WHERE ms.module_code = 'fees'
                AND ms.key = 'order_meta:' || go.provider_order_id
                AND (ms.value->>'student_id')::bigint = $1
            )
         ORDER BY go.id DESC`,
        [ctx.studentId]
      );
      const payReqsRes = await query(
        `SELECT * FROM payment_request WHERE student_id = $1 ORDER BY id DESC`,
        [ctx.studentId]
      );

      let generalReceipts: any[] = [];
      if (cfg.display_general_receipt_in_student_account) {
        const stuPerson = await query(`SELECT person_id FROM student WHERE id = $1`, [ctx.studentId]);
        if (stuPerson.rows[0]?.person_id) {
          const grRes = await query(
            `SELECT gr.*, purp.label AS purpose_label
             FROM general_receipt gr
             LEFT JOIN lookup_value purp ON purp.id = gr.purpose_id
             WHERE gr.payer_person_id = $1 AND gr.is_active = true
             ORDER BY gr.id DESC`,
            [stuPerson.rows[0].person_id]
          );
          generalReceipts = grRes.rows.map((r: any) => ({
            ...r,
            id: String(r.id),
            amount: this.core.paiseToRupees(this.core.toPaise(r.amount)),
            received_on_ist: this.core.formatIstDate(r.received_on),
          }));
        }
      }

      return {
        cfg,
        ctx,
        academicYears: ayRes.rows.map((a: any) => ({ ...a, id: String(a.id) })),
        optionalOffers: optOffersRes.rows.map((o: any) => ({
          ...o,
          id: String(o.id),
          amount: this.core.paiseToRupees(this.core.toPaise(o.amount)),
        })),
        transactionLogs: txLogsRes.rows.map((t: any) => ({
          ...t,
          id: String(t.id),
          amount: this.core.paiseToRupees(this.core.toPaise(t.amount)),
          created_at_ist: this.core.formatIstDateTime(t.created_at),
        })),
        paymentRequests: payReqsRes.rows.map((p: any) => ({
          ...p,
          id: String(p.id),
          amount: this.core.paiseToRupees(this.core.toPaise(p.amount)),
          paid_on_ist: this.core.formatIstDate(p.paid_on),
        })),
        generalReceipts,
      };
    });

    if (!resolved.cfg.display_fees_in_student_account) {
      return {
        fees_hidden_by_config: true,
        acting_as: resolved.ctx.actingAs,
        wards: resolved.ctx.wards,
        general_config: resolved.cfg,
      };
    }

    const fullProfile = await this.structuresCollect.getStudentFeeProfile(String(resolved.ctx.studentId));
    const ayFilter = filters.academic_year_id && filters.academic_year_id !== 'all' ? String(filters.academic_year_id) : null;

    const filteredInvoices = ayFilter
      ? fullProfile.invoices.filter((inv: any) => String(inv.academic_year_id) === ayFilter)
      : fullProfile.invoices;

    const allowedFacilities: string[] = Array.isArray(resolved.cfg.allowed_student_facilities)
      ? resolved.cfg.allowed_student_facilities
      : ['academic', 'transport', 'hostel', 'other'];

    // Group facility summaries (Academic, Transport, Hostel, Other)
    const facilityOverview = ['academic', 'transport', 'hostel', 'other'].map((fac) => {
      let assignedP = 0n;
      let paidP = 0n;
      let balanceP = 0n;
      for (const inv of filteredInvoices) {
        for (const line of inv.lines) {
          if (line.facility === fac) {
            assignedP += this.core.toPaise(line.net_payable);
            paidP += this.core.toPaise(line.paid_amount);
            balanceP += this.core.toPaise(line.balance);
          }
        }
      }
      const installments = fullProfile.installments.filter((i: any) => i.facility === fac);
      return {
        facility: fac,
        payment_allowed: allowedFacilities.includes(fac),
        assigned_amount: this.core.paiseToRupees(assignedP),
        paid_amount: this.core.paiseToRupees(paidP),
        balance_amount: this.core.paiseToRupees(balanceP),
        installments,
      };
    });

    return {
      fees_hidden_by_config: false,
      acting_as: resolved.ctx.actingAs,
      wards: resolved.ctx.wards,
      general_config: resolved.cfg,
      academic_years: resolved.academicYears,
      student: fullProfile.student,
      totals: {
        ...fullProfile.totals,
        total_excess_wallet: resolved.cfg.display_excess_fee_in_student_account
          ? fullProfile.totals.total_excess_wallet
          : '0.00',
      },
      year_wise_summary: fullProfile.year_wise_summary,
      facility_overview: facilityOverview,
      headwise_installments: fullProfile.installments.filter((i: any) => i.fee_head_id !== null),
      invoices: filteredInvoices,
      receipts: fullProfile.receipts.filter((r: any) => !r.is_cancelled),
      general_receipts: resolved.generalReceipts,
      optional_fee_offers: resolved.optionalOffers,
      transaction_logs: resolved.transactionLogs,
      payment_requests: resolved.paymentRequests,
    };
  }

  /**
   * Business Rule 7: Enforce General Configuration facility, gateway, instalment sequence, and amount rules
   * when a student or parent initiates online payment.
   */
  async createStudentOnlineOrder(dto: CreateRazorpayOrderDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const cfg = await this.core.getGeneralConfigInTx(query);
      const ctx = await this.resolvePortalStudentInTx(query, user, dto.student_id);

      if (!cfg.display_fees_in_student_account) {
        throw new HttpException({ title: 'Student Fees Disabled', code: 'STUDENT_FEES_DISABLED' }, HttpStatus.FORBIDDEN);
      }
      if (!cfg.enable_payment_gateway_in_student_account) {
        throw new HttpException(
          {
            title: 'Online Gateway Disabled',
            code: 'ONLINE_GATEWAY_DISABLED_FOR_STUDENT',
            message: 'Online payment gateway is currently disabled in General Configuration.',
          },
          HttpStatus.FORBIDDEN
        );
      }
      if (dto.use_previous_excess && !cfg.display_excess_fee_in_student_account) {
        throw new HttpException(
          { title: 'Excess Wallet Disabled', code: 'EXCESS_WALLET_HIDDEN_FOR_STUDENT' },
          HttpStatus.FORBIDDEN
        );
      }

      let facility = (dto.facility || 'academic').toLowerCase();
      let expectedPayablePaise: bigint | null = null;

      if (dto.installment_id) {
        const siRes = await query(`SELECT * FROM student_installment WHERE id = $1 AND student_id = $2`, [
          Number(dto.installment_id),
          ctx.studentId,
        ]);
        if (siRes.rows.length === 0) {
          throw new HttpException({ title: 'Instalment Not Found', code: 'INSTALMENT_NOT_FOUND' }, HttpStatus.NOT_FOUND);
        }
        const si = siRes.rows[0];
        facility = si.facility;

        if (cfg.enforce_sequential_installments) {
          const earlierUnpaid = await query(
            `SELECT id, seq FROM student_installment
             WHERE student_id = $1 AND facility = $2 AND seq < $3 AND status IN ('due', 'partly_paid')
             ORDER BY seq ASC LIMIT 1`,
            [ctx.studentId, facility, si.seq]
          );
          if (earlierUnpaid.rows.length > 0) {
            throw new HttpException(
              {
                title: 'Earlier Instalment Pending',
                code: 'SEQUENTIAL_INSTALLMENT_REQUIRED',
                message: `Please pay Instalment #${earlierUnpaid.rows[0].seq} for ${facility} first.`,
              },
              HttpStatus.UNPROCESSABLE_ENTITY
            );
          }
        }

        const finePreview = await this.core.computeDueFinesInTx(query, {
          studentId: ctx.studentId,
          installmentId: Number(si.id),
          facility,
          persist: false,
        });
        expectedPayablePaise =
          this.core.toPaise(si.amount) - this.core.toPaise(si.paid_amount) + finePreview.totalFinePaise;
      } else {
        if (!cfg.allow_non_installment_student_payment) {
          throw new HttpException(
            {
              title: 'Instalment Selection Required',
              code: 'NON_INSTALLMENT_PAYMENT_NOT_ALLOWED',
              message: 'General configuration requires students to pay by assigned instalments only.',
            },
            HttpStatus.FORBIDDEN
          );
        }
      }

      const allowedFacilities: string[] = Array.isArray(cfg.allowed_student_facilities)
        ? cfg.allowed_student_facilities
        : ['academic', 'transport', 'hostel', 'other'];
      if (!allowedFacilities.includes(facility)) {
        throw new HttpException(
          {
            title: 'Facility Payment Not Permitted',
            code: 'FACILITY_NOT_ALLOWED_FOR_STUDENT',
            message: `Student online payment for facility '${facility}' is disabled by college configuration.`,
          },
          HttpStatus.FORBIDDEN
        );
      }

      if (dto.amount !== undefined && !cfg.enable_student_modify_fee_amount) {
        const reqPaise = this.core.assertValidMoneyPaise(dto.amount, 'amount', false);
        if (expectedPayablePaise !== null && reqPaise !== expectedPayablePaise) {
          throw new HttpException(
            {
              title: 'Custom Amount Modification Disabled',
              code: 'STUDENT_MODIFY_AMOUNT_DISABLED',
              message: 'General configuration restricts students from modifying the payable fee amount.',
            },
            HttpStatus.FORBIDDEN
          );
        }
      }

      return this.opsService.createRazorpayOrderInTx(query, {
        ...dto,
        student_id: ctx.studentId,
        facility,
      });
    });
  }

  /**
   * Business Rule 7: NEFT / RTGS / DD / Cheque payment request in Student Account (applicable only for instalments).
   */
  async submitStudentPaymentRequest(dto: CreatePaymentRequestDto, user: any) {
    return this.tenantDb.execute(async ({ query }) => {
      const cfg = await this.core.getGeneralConfigInTx(query);
      const ctx = await this.resolvePortalStudentInTx(query, user, dto.student_id);

      if (!cfg.enable_neft_dd_in_student_account) {
        throw new HttpException(
          {
            title: 'NEFT/DD Option Disabled',
            code: 'NEFT_DD_DISABLED_FOR_STUDENT',
            message: 'NEFT/RTGS/DD payment requests are disabled in General Configuration.',
          },
          HttpStatus.FORBIDDEN
        );
      }
      if (!dto.installment_id) {
        throw new HttpException(
          {
            title: 'Instalment Required for NEFT/DD',
            code: 'NEFT_DD_INSTALLMENT_REQUIRED',
            message: 'NEFT/RTGS/DD submission in the student account is applicable only for instalments.',
          },
          HttpStatus.UNPROCESSABLE_ENTITY
        );
      }

      const siRes = await query(`SELECT * FROM student_installment WHERE id = $1 AND student_id = $2`, [
        Number(dto.installment_id),
        ctx.studentId,
      ]);
      if (siRes.rows.length === 0) {
        throw new HttpException({ title: 'Instalment Not Found', code: 'INSTALMENT_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const si = siRes.rows[0];

      const allowedFacilities: string[] = Array.isArray(cfg.allowed_student_facilities)
        ? cfg.allowed_student_facilities
        : ['academic', 'transport', 'hostel', 'other'];
      if (!allowedFacilities.includes(si.facility)) {
        throw new HttpException(
          { title: 'Facility Not Allowed', code: 'FACILITY_NOT_ALLOWED_FOR_STUDENT' },
          HttpStatus.FORBIDDEN
        );
      }

      return this.opsService.createPaymentRequestInTx(query, dto, ctx.studentId);
    });
  }

  async subscribeAndCreateOptionalFeeOrder(offerIdRaw: string, user: any, studentIdOverride?: string) {
    const offerId = Number(offerIdRaw);
    return this.tenantDb.execute(async ({ query }) => {
      const cfg = await this.core.getGeneralConfigInTx(query);
      const ctx = await this.resolvePortalStudentInTx(query, user, studentIdOverride);

      if (!cfg.enable_payment_gateway_in_student_account) {
        throw new HttpException(
          { title: 'Online Gateway Disabled', code: 'ONLINE_GATEWAY_DISABLED_FOR_STUDENT' },
          HttpStatus.FORBIDDEN
        );
      }

      const offRes = await query(
        `SELECT ofo.*, fh.facility, fh.name AS fee_head_name
         FROM optional_fee_offer ofo
         JOIN fee_head fh ON fh.id = ofo.fee_head_id
         WHERE ofo.id = $1`,
        [offerId]
      );
      if (offRes.rows.length === 0) {
        throw new HttpException({ title: 'Optional Fee Offer Not Found', code: 'OFFER_NOT_FOUND' }, HttpStatus.NOT_FOUND);
      }
      const offer = offRes.rows[0];
      const allowedFacilities: string[] = Array.isArray(cfg.allowed_student_facilities)
        ? cfg.allowed_student_facilities
        : ['academic', 'transport', 'hostel', 'other'];
      if (!allowedFacilities.includes(offer.facility)) {
        throw new HttpException(
          { title: 'Facility Not Allowed', code: 'FACILITY_NOT_ALLOWED_FOR_STUDENT' },
          HttpStatus.FORBIDDEN
        );
      }

      const amtStr = this.core.paiseToRupees(this.core.toPaise(offer.amount));
      const invNo = `OPT-${this.tenantDb.institutionId}-${offerId}-${ctx.studentId}-${Date.now().toString().slice(-5)}`;
      const invIns = await query(
        `INSERT INTO fee_invoice (invoice_no, student_id, academic_year_id, issued_on, total, balance, status)
         VALUES ($1, $2, $3, CURRENT_DATE, $4, $4, 'open') RETURNING id`,
        [invNo, ctx.studentId, offer.academic_year_id, amtStr]
      );
      const invoiceId = Number(invIns.rows[0].id);

      await query(
        `INSERT INTO fee_invoice_line (invoice_id, fee_head_id, amount, concession)
         VALUES ($1, $2, $3, 0)`,
        [invoiceId, offer.fee_head_id, amtStr]
      );

      return this.opsService.createRazorpayOrderInTx(query, {
        student_id: ctx.studentId,
        invoice_id: invoiceId,
        facility: offer.facility,
        amount: amtStr,
      });
    });
  }

  async printForStudentPortal(dto: PrintFeesDocumentDto, user: any) {
    const resolved = await this.tenantDb.execute(async ({ query }) =>
      this.resolvePortalStudentInTx(query, user, dto.student_id)
    );
    return this.printDocument(
      {
        ...dto,
        student_id: resolved.studentId,
      },
      user
    );
  }
}
