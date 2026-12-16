'use client';

import React, { useState } from 'react';
import { Button, Badge } from '@campus-erp/ui';

interface EngagementOpsTabsProps {
  activeTab: string;
  options: any;
  leadsList: any[];
  applicationsList: any[];
  campaignsData: { data: any[] };
  ivrData: { kpis: any; counsellorMetrics: any[]; data: any[] };
  workflowsData: { data: any[] };
  queriesData: { data: any[] };
  studentCrmData: { data: any[] };
  feesData: any;
  reportsData: { definitions: any[]; runs: any[] };
  offersData: { data: any[] };
  evaluationsData: { rounds: any[]; scores: any[] };
  onPrintPdf: (payload: Record<string, any>) => Promise<void>;
  onRefresh: () => Promise<void>;
  notify: (msg: string) => void;
  reportError: (msg: string) => void;
}

export function EngagementAndOperationsTabs({
  activeTab,
  options,
  leadsList,
  applicationsList,
  campaignsData,
  ivrData,
  workflowsData,
  queriesData,
  studentCrmData,
  feesData,
  reportsData,
  offersData,
  evaluationsData,
  onPrintPdf,
  onRefresh,
  notify,
  reportError,
}: EngagementOpsTabsProps) {
  // Ad Campaign state
  const [campName, setCampName] = useState('');
  const [campChannel, setCampChannel] = useState('social');
  const [campBudget, setCampBudget] = useState('150000.00');
  const [campAyId, setCampAyId] = useState('');

  // IVR Dialer state
  const [dialEnquiryId, setDialEnquiryId] = useState('');
  const [dialOutcome, setDialOutcome] = useState('answered');
  const [dialDuration, setDialDuration] = useState('210');

  // Workflow state
  const [wfName, setWfName] = useState('');
  const [wfTrigger, setWfTrigger] = useState('lead_created');
  const [wfActionStage, setWfActionStage] = useState('qualified');

  // Query Manager state
  const [qryEnquiryId, setQryEnquiryId] = useState('');
  const [qryText, setQryText] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  // Report Builder state
  const [repCode, setRepCode] = useState('');
  const [repName, setRepName] = useState('');
  const [repSource, setRepSource] = useState('leads');
  const [activeRunResult, setActiveRunResult] = useState<any | null>(null);

  // Post Application Offer state
  const [offerEnquiryId, setOfferEnquiryId] = useState('');
  const [offerProgramId, setOfferProgramId] = useState('');
  const [offerValidUntil, setOfferValidUntil] = useState('2026-12-31');

  // Multi-Round Evaluation state
  const [roundName, setRoundName] = useState('');
  const [roundSeq, setRoundSeq] = useState('1');
  const [roundMax, setRoundMax] = useState('100');
  const [roundWeight, setRoundWeight] = useState('50');
  const [roundProgId, setRoundProgId] = useState('');
  const [scoreRoundId, setScoreRoundId] = useState('');
  const [scoreAppId, setScoreAppId] = useState('');
  const [scoreValue, setScoreValue] = useState('82');
  const [scoreResult, setScoreResult] = useState('pass');

  // =========================================================================
  // TAB 8: AD CAMPAIGNS (crm_campaign)
  // =========================================================================
  if (activeTab === 'ad_campaigns') {
    const createCamp = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        const res = await fetch('/api/v1/admission-crm/campaigns', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: campName,
            channel: campChannel,
            budget: campBudget,
            academic_year_id: campAyId || undefined,
          }),
        });
        const b = await res.json();
        if (!res.ok) throw new Error(b.message || 'Failed to create campaign');
        setCampName('');
        notify('Ad campaign created.');
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    return (
      <div className="space-y-6" data-testid="crm-campaigns-panel">
        <form onSubmit={createCamp} className="bg-white border border-[#D5DBD7] rounded-lg p-5 flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1">Campaign name *</label>
            <input
              required
              type="text"
              placeholder="e.g. Engineering CET Search & Social"
              value={campName}
              onChange={(e) => setCampName(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs w-60"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1">Channel</label>
            <select
              value={campChannel}
              onChange={(e) => setCampChannel(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="social">Social media</option>
              <option value="web_form">Web form</option>
              <option value="publisher">Publisher</option>
              <option value="fair">Education fair</option>
              <option value="referral">Referral</option>
              <option value="walk_in">Walk-in</option>
              <option value="phone">Phone / Helpline</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1">Budget (₹)</label>
            <input
              type="text"
              value={campBudget}
              onChange={(e) => setCampBudget(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs w-32"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1">Academic year</label>
            <select
              value={campAyId}
              onChange={(e) => setCampAyId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="">Current session</option>
              {(options?.academicYears || []).map((ay: any) => (
                <option key={ay.id} value={ay.id}>
                  {ay.label}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" size="sm">
            Create campaign
          </Button>
        </form>

        <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] leading-[18px]">
              <thead className="bg-[#F4F6F3] text-[#5D676E] border-b border-[#D5DBD7]">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">Campaign</th>
                  <th className="text-left px-4 py-3 font-semibold">Channel</th>
                  <th className="text-right px-4 py-3 font-semibold">Budget (₹)</th>
                  <th className="text-right px-4 py-3 font-semibold">Leads</th>
                  <th className="text-right px-4 py-3 font-semibold">Admitted</th>
                  <th className="text-right px-4 py-3 font-semibold">Effective CPL (₹)</th>
                  <th className="text-right px-4 py-3 font-semibold">Conversion %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {(campaignsData.data || []).map((c: any) => (
                  <tr key={c.id} className="hover:bg-[#F4F6F3]">
                    <td className="px-4 py-3 font-semibold text-[#22272B]">{c.name}</td>
                    <td className="px-4 py-3">
                      <Badge variant="info">{c.channel}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">₹{c.budget || '0.00'}</td>
                    <td className="px-4 py-3 text-right">{c.leads_count}</td>
                    <td className="px-4 py-3 text-right">{c.admitted_count}</td>
                    <td className="px-4 py-3 text-right">₹{c.effective_cpl}</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#1F7A4D]">{c.conversion_pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // TAB 9: IVR DASHBOARD & MOBILE APP IVR CALLING (crm_call)
  // =========================================================================
  if (activeTab === 'ivr_dashboard') {
    const k = ivrData?.kpis || {};
    const initiateCall = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        const res = await fetch('/api/v1/admission-crm/calls/initiate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            enquiry_id: dialEnquiryId,
            dialer_source: 'mobile_app',
            simulated_outcome: dialOutcome,
            duration_sec: Number(dialDuration || 0),
          }),
        });
        const b = await res.json();
        if (!res.ok) throw new Error(b.message || 'IVR call failed');
        notify('Mobile App / IVR call logged and synced to lead timeline.');
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    return (
      <div className="space-y-6" data-testid="crm-ivr-panel">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <p className="text-xs text-[#5D676E]">Total IVR calls</p>
            <p className="text-2xl font-bold text-[#22272B] mt-1">{k.total_calls ?? 0}</p>
          </div>
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <p className="text-xs text-[#5D676E]">Answered calls</p>
            <p className="text-2xl font-bold text-[#1F7A4D] mt-1">{k.answered_calls ?? 0}</p>
          </div>
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <p className="text-xs text-[#5D676E]">Missed calls</p>
            <p className="text-2xl font-bold text-[#B42318] mt-1">{k.missed_calls ?? 0}</p>
          </div>
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <p className="text-xs text-[#5D676E]">Inbound / Outbound</p>
            <p className="text-2xl font-bold text-[#1E3A5F] mt-1">
              {k.inbound_calls ?? 0} / {k.outbound_calls ?? 0}
            </p>
          </div>
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <p className="text-xs text-[#5D676E]">Avg talk duration</p>
            <p className="text-2xl font-bold text-[#22272B] mt-1">{k.avg_duration_sec ?? 0}s</p>
          </div>
        </div>

        <form onSubmit={initiateCall} className="bg-white border border-[#D5DBD7] rounded-lg p-5 flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-semibold text-[#22272B] mb-1">
              IVR Calling — Admission CRM Mobile App & Click-to-Call
            </label>
            <select
              required
              value={dialEnquiryId}
              onChange={(e) => setDialEnquiryId(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-xs bg-white"
            >
              <option value="">Select lead to dial</option>
              {leadsList.map((l: any) => (
                <option key={l.id} value={l.id}>
                  {l.applicant_name} ({l.phone || 'No phone'})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1">Call outcome</label>
            <select
              value={dialOutcome}
              onChange={(e) => setDialOutcome(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-2 text-xs bg-white"
            >
              <option value="answered">Answered</option>
              <option value="missed">Missed</option>
              <option value="busy">Busy</option>
              <option value="failed">Failed</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1">Duration (sec)</label>
            <input
              type="number"
              min={0}
              value={dialDuration}
              onChange={(e) => setDialDuration(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-2 text-xs w-24"
            />
          </div>
          <Button type="submit" size="sm">
            Initiate IVR call
          </Button>
        </form>

        <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] leading-[18px]">
              <thead className="bg-[#F4F6F3] text-[#5D676E] border-b border-[#D5DBD7]">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">Applicant</th>
                  <th className="text-left px-4 py-3 font-semibold">Counsellor</th>
                  <th className="text-left px-4 py-3 font-semibold">Direction</th>
                  <th className="text-left px-4 py-3 font-semibold">Status</th>
                  <th className="text-right px-4 py-3 font-semibold">Duration</th>
                  <th className="text-left px-4 py-3 font-semibold">Started (IST)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {(ivrData?.data || []).map((call: any) => (
                  <tr key={call.id}>
                    <td className="px-4 py-3 font-semibold text-[#22272B]">{call.applicant_name || 'Helpline caller'}</td>
                    <td className="px-4 py-3">{call.counsellor_name || 'IVR Queue'}</td>
                    <td className="px-4 py-3 uppercase text-xs font-semibold">{call.direction}</td>
                    <td className="px-4 py-3">
                      <Badge variant={call.status === 'answered' ? 'success' : 'danger'}>{call.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">{call.duration_sec ?? 0}s</td>
                    <td className="px-4 py-3 text-xs text-[#5D676E]">{call.started_at_ist}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // TAB 10: WORKFLOW (crm_workflow — Workflow Automation)
  // =========================================================================
  if (activeTab === 'workflow') {
    const createWf = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        const res = await fetch('/api/v1/admission-crm/workflows', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: wfName,
            trigger: wfTrigger,
            conditions: {},
            actions: [
              { type: 'change_stage', stage: wfActionStage },
              { type: 'create_followup', channel: 'call', delay_days: 1, note: `Auto follow-up: ${wfName}` },
            ],
            is_active: true,
          }),
        });
        const b = await res.json();
        if (!res.ok) throw new Error(b.message || 'Workflow creation failed');
        setWfName('');
        notify('CRM workflow automation created.');
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    const runWf = async (id: string) => {
      try {
        const res = await fetch(`/api/v1/admission-crm/workflows/${id}/execute`, { method: 'POST' });
        const b = await res.json();
        if (!res.ok) throw new Error(b.message || 'Workflow execution failed');
        notify(`Executed workflow across ${b.evaluated_leads} lead(s).`);
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    return (
      <div className="space-y-6" data-testid="crm-workflow-panel">
        <form onSubmit={createWf} className="bg-white border border-[#D5DBD7] rounded-lg p-5 flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1">Workflow automation name *</label>
            <input
              required
              type="text"
              placeholder="e.g. Auto-qualify & schedule 24h call"
              value={wfName}
              onChange={(e) => setWfName(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs w-64"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1">Trigger event</label>
            <select
              value={wfTrigger}
              onChange={(e) => setWfTrigger(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="lead_created">When lead is created</option>
              <option value="stage_changed">When funnel stage changes</option>
              <option value="form_submitted">When application form is submitted</option>
              <option value="no_activity_days">No activity threshold</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1">Automated stage transition</label>
            <select
              value={wfActionStage}
              onChange={(e) => setWfActionStage(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="qualified">Move to Qualified + Schedule Call</option>
              <option value="applied">Move to Applied + Schedule Call</option>
              <option value="offered">Move to Offered + Schedule Call</option>
            </select>
          </div>
          <Button type="submit" size="sm">
            Save workflow
          </Button>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(workflowsData.data || []).map((wf: any) => (
            <div key={wf.id} className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-sm text-[#22272B]">{wf.name}</h4>
                <Badge variant={wf.is_active ? 'success' : 'neutral'}>
                  {wf.is_active ? 'Active' : 'Disabled'}
                </Badge>
              </div>
              <p className="text-xs text-[#5D676E]">
                Trigger: <code>{wf.trigger}</code>
              </p>
              <div className="pt-2 flex justify-end">
                <Button size="sm" variant="secondary" onClick={() => runWf(wf.id)}>
                  Run workflow now
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // =========================================================================
  // TAB 11: QUERY MANAGER (crm_query)
  // =========================================================================
  if (activeTab === 'query_manager') {
    const createQry = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        const res = await fetch('/api/v1/admission-crm/queries', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enquiry_id: qryEnquiryId, question: qryText }),
        });
        const b = await res.json();
        if (!res.ok) throw new Error(b.message || 'Failed to log query');
        setQryText('');
        notify('Applicant query logged.');
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    const replyQuery = async (id: string) => {
      const answer = replyDrafts[id]?.trim();
      if (!answer) return;
      try {
        const res = await fetch(`/api/v1/admission-crm/queries/${id}/answer`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ answer, status: 'answered' }),
        });
        const b = await res.json();
        if (!res.ok) throw new Error(b.message || 'Reply failed');
        setReplyDrafts((p) => ({ ...p, [id]: '' }));
        notify('Query answered.');
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    return (
      <div className="space-y-6" data-testid="crm-queries-panel">
        <form onSubmit={createQry} className="bg-white border border-[#D5DBD7] rounded-lg p-5 flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1">Lead / Applicant *</label>
            <select
              required
              value={qryEnquiryId}
              onChange={(e) => setQryEnquiryId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs bg-white w-56"
            >
              <option value="">Select applicant</option>
              {leadsList.map((l: any) => (
                <option key={l.id} value={l.id}>
                  {l.applicant_name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex-1 min-w-[220px]">
            <label className="block text-xs font-semibold text-[#22272B] mb-1">Applicant question *</label>
            <input
              required
              type="text"
              placeholder="e.g. Is hostel accommodation available for first-year B.Tech?"
              value={qryText}
              onChange={(e) => setQryText(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded px-3 py-1.5 text-xs"
            />
          </div>
          <Button type="submit" size="sm">
            Raise query
          </Button>
        </form>

        <div className="space-y-3">
          {(queriesData.data || []).map((q: any) => (
            <div key={q.id} className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-[#22272B]">{q.applicant_name}</span>
                <Badge variant={q.status === 'open' ? 'attention' : 'success'}>{q.status}</Badge>
              </div>
              <p className="text-xs text-[#22272B]">
                <strong>Q:</strong> {q.question}
              </p>
              {q.answer ? (
                <p className="text-xs text-[#1F7A4D] bg-[#E5F3EB] p-2.5 rounded">
                  <strong>Answer:</strong> {q.answer}
                </p>
              ) : (
                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    placeholder="Write official counselling response..."
                    value={replyDrafts[q.id] || ''}
                    onChange={(e) => setReplyDrafts((p) => ({ ...p, [q.id]: e.target.value }))}
                    className="flex-1 border border-[#D5DBD7] rounded px-3 py-1.5 text-xs"
                  />
                  <Button size="sm" onClick={() => replyQuery(q.id)}>
                    Send answer
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // =========================================================================
  // TAB 12: STUDENT CRM (admission_enquiry + student)
  // =========================================================================
  if (activeTab === 'student_crm') {
    const convertStudent = async (enquiryId: string) => {
      try {
        const res = await fetch(`/api/v1/admission-crm/student-crm/${enquiryId}/convert-to-student`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        });
        const b = await res.json();
        if (!res.ok) throw new Error(b.message || 'Student conversion failed');
        notify(`Enrolled student record created (${b.admission_no || b.student_id}).`);
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    return (
      <div className="space-y-5" data-testid="crm-student-crm-panel">
        <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#D5DBD7]">
            <h3 className="text-sm font-bold text-[#22272B]">
              Student CRM — Pre-admission counselling to enrolled student lifecycle
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] leading-[18px]">
              <thead className="bg-[#F4F6F3] text-[#5D676E] border-b border-[#D5DBD7]">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">Candidate</th>
                  <th className="text-left px-4 py-3 font-semibold">Programme</th>
                  <th className="text-left px-4 py-3 font-semibold">CRM Stage</th>
                  <th className="text-left px-4 py-3 font-semibold">Admission No.</th>
                  <th className="text-left px-4 py-3 font-semibold">Student Status</th>
                  <th className="text-right px-4 py-3 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {(studentCrmData.data || []).map((row: any) => (
                  <tr key={row.enquiry_id}>
                    <td className="px-4 py-3 font-semibold text-[#22272B]">{row.applicant_name}</td>
                    <td className="px-4 py-3">{row.program_code || '—'}</td>
                    <td className="px-4 py-3">
                      <Badge variant="info">{row.stage}</Badge>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{row.admission_no || 'Pending registration'}</td>
                    <td className="px-4 py-3">
                      {row.student_id ? (
                        <Badge variant="success">{row.student_status || 'active'}</Badge>
                      ) : (
                        <Badge variant="attention">Ready to enroll</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {!row.student_id && (
                        <Button size="sm" onClick={() => convertStudent(row.enquiry_id)}>
                          Enroll as student
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // TAB 13: FEES MANAGER (payment, gateway_order, fee_invoice)
  // =========================================================================
  if (activeTab === 'fees_manager') {
    const k = feesData?.kpis || {};
    const verifyChallan = async (id: string) => {
      try {
        const res = await fetch(`/api/v1/admission-crm/challans/${id}/verify`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'bank_transfer' }),
        });
        const b = await res.json();
        if (!res.ok) throw new Error(b.message || 'Challan verification failed');
        notify(`Challan verified and receipt ${b.payment?.receipt_no} booked.`);
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    return (
      <div className="space-y-6" data-testid="crm-fees-manager-panel">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <p className="text-xs text-[#5D676E]">Total invoiced fees</p>
            <p className="text-2xl font-bold text-[#22272B] mt-1">₹{k.total_invoiced ?? '0.00'}</p>
            <p className="text-xs text-[#5D676E] mt-1">{k.invoice_count ?? 0} fee invoices / challans</p>
          </div>
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <p className="text-xs text-[#5D676E]">Gross payments collected</p>
            <p className="text-2xl font-bold text-[#1F7A4D] mt-1">₹{k.gross_collected ?? '0.00'}</p>
            <p className="text-xs text-[#5D676E] mt-1">{k.payment_count ?? 0} receipts booked</p>
          </div>
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <p className="text-xs text-[#5D676E]">Pending balance</p>
            <p className="text-2xl font-bold text-[#8C6207] mt-1">₹{k.total_balance ?? '0.00'}</p>
            <p className="text-xs text-[#5D676E] mt-1">{k.pending_challans ?? 0} open challans</p>
          </div>
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <p className="text-xs text-[#5D676E]">Online Razorpay gateway</p>
            <p className="text-2xl font-bold text-[#1E3A5F] mt-1">₹{k.online_gateway_collected ?? '0.00'}</p>
            <p className="text-xs text-[#5D676E] mt-1">
              {k.paid_gateway_orders ?? 0} paid / {k.total_gateway_orders ?? 0} orders
            </p>
          </div>
        </div>

        <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-hidden">
          <div className="px-5 py-3 border-b border-[#D5DBD7] font-bold text-sm">
            Admission fee invoices & challan verification
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] leading-[18px]">
              <thead className="bg-[#F4F6F3] text-[#5D676E] border-b border-[#D5DBD7]">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">Invoice / Challan No.</th>
                  <th className="text-left px-4 py-3 font-semibold">Student</th>
                  <th className="text-right px-4 py-3 font-semibold">Total (₹)</th>
                  <th className="text-right px-4 py-3 font-semibold">Balance (₹)</th>
                  <th className="text-left px-4 py-3 font-semibold">Status</th>
                  <th className="text-right px-4 py-3 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {(feesData?.invoices || []).slice(0, 20).map((inv: any) => (
                  <tr key={inv.id}>
                    <td className="px-4 py-3 font-mono text-xs">{inv.invoice_no}</td>
                    <td className="px-4 py-3 font-medium">{inv.student_name}</td>
                    <td className="px-4 py-3 text-right">₹{inv.total}</td>
                    <td className="px-4 py-3 text-right">₹{inv.balance}</td>
                    <td className="px-4 py-3">
                      <Badge variant={inv.status === 'paid' ? 'success' : 'attention'}>{inv.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {inv.status !== 'paid' && Number(inv.balance) > 0 && (
                        <Button size="sm" variant="secondary" onClick={() => verifyChallan(inv.id)}>
                          Verify challan
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // TAB 14: REPORT BUILDER (report_definition, report_run)
  // =========================================================================
  if (activeTab === 'report_builder') {
    const createDef = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        const res = await fetch('/api/v1/admission-crm/reports/definitions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: repCode || `crm_rep_${Date.now()}`,
            name: repName,
            framework: 'custom',
            definition: { data_source: repSource },
          }),
        });
        const b = await res.json();
        if (!res.ok) throw new Error(b.message || 'Failed to save report definition');
        setRepCode('');
        setRepName('');
        notify('Custom CRM report definition created.');
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    const runRep = async (defId: string) => {
      try {
        const res = await fetch(`/api/v1/admission-crm/reports/definitions/${defId}/run`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        });
        const b = await res.json();
        if (!res.ok) throw new Error(b.message || 'Failed to run report');
        setActiveRunResult(b);
        notify(`Generated report snapshot (${b.data?.row_count ?? 0} rows).`);
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    return (
      <div className="space-y-6" data-testid="crm-report-builder-panel">
        <form onSubmit={createDef} className="bg-white border border-[#D5DBD7] rounded-lg p-5 flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1">Report name *</label>
            <input
              required
              type="text"
              placeholder="e.g. Programme-wise Lead Conversion Audit"
              value={repName}
              onChange={(e) => setRepName(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs w-64"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1">Data source</label>
            <select
              value={repSource}
              onChange={(e) => setRepSource(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="leads">Leads & Counselling Funnel</option>
              <option value="publishers">Publishers & Consultancies</option>
              <option value="calls">IVR Call Analytics</option>
            </select>
          </div>
          <Button type="submit" size="sm">
            Save report definition
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => onPrintPdf({ report_code: 'leads_register' })}
          >
            Print PDF register
          </Button>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(reportsData.definitions || []).map((def: any) => (
            <div key={def.id} className="bg-white border border-[#D5DBD7] rounded-lg p-4 flex items-center justify-between">
              <div>
                <h4 className="font-bold text-sm text-[#22272B]">{def.name}</h4>
                <p className="text-xs text-[#5D676E]">
                  Code: <code>{def.code}</code> · Source: {def.definition?.data_source || 'leads'}
                </p>
              </div>
              <Button size="sm" onClick={() => runRep(def.id)}>
                Generate report
              </Button>
            </div>
          ))}
        </div>

        {activeRunResult?.data?.rows && (
          <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-hidden">
            <div className="px-5 py-3 border-b border-[#D5DBD7] font-bold text-sm">
              Generated report output: {activeRunResult.data.report_name} ({activeRunResult.data.row_count} rows)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#F4F6F3] text-[#5D676E] border-b border-[#D5DBD7]">
                  <tr>
                    {(activeRunResult.data.columns || []).map((c: string) => (
                      <th key={c} className="text-left px-4 py-2.5 font-semibold uppercase">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D5DBD7]">
                  {activeRunResult.data.rows.slice(0, 15).map((r: any, idx: number) => (
                    <tr key={idx}>
                      {(activeRunResult.data.columns || []).map((c: string) => (
                        <td key={c} className="px-4 py-2">
                          {String(r[c] ?? '—')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // TAB 15: POST APPLICATION (admission_offer)
  // =========================================================================
  if (activeTab === 'post_application') {
    const issueOffer = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        const res = await fetch('/api/v1/admission-crm/offers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            enquiry_id: offerEnquiryId,
            program_id: offerProgramId,
            valid_until: offerValidUntil,
            require_workflow_approval: true,
          }),
        });
        const b = await res.json();
        if (!res.ok) throw new Error(b.message || 'Offer creation failed');
        notify('Provisional admission offer issued.');
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    const verifyId = async (id: string) => {
      try {
        const res = await fetch(`/api/v1/admission-crm/offers/${id}/verify-identity`, { method: 'POST' });
        if (!res.ok) throw new Error('Identity verification failed');
        notify('Candidate identity verified.');
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    const decide = async (id: string, decision: string) => {
      try {
        const res = await fetch(`/api/v1/admission-crm/offers/${id}/decision`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision }),
        });
        if (!res.ok) throw new Error('Offer decision failed');
        notify(`Offer marked ${decision}.`);
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    return (
      <div className="space-y-6" data-testid="crm-post-application-panel">
        <form onSubmit={issueOffer} className="bg-white border border-[#D5DBD7] rounded-lg p-5 flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1">Applicant *</label>
            <select
              required
              value={offerEnquiryId}
              onChange={(e) => setOfferEnquiryId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs bg-white w-56"
            >
              <option value="">Select applicant</option>
              {leadsList.map((l: any) => (
                <option key={l.id} value={l.id}>
                  {l.applicant_name} ({l.stage})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1">Offered programme *</label>
            <select
              required
              value={offerProgramId}
              onChange={(e) => setOfferProgramId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs bg-white w-52"
            >
              <option value="">Select programme</option>
              {(options?.programs || []).map((pr: any) => (
                <option key={pr.id} value={pr.id}>
                  {pr.code} — {pr.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1">Valid until</label>
            <input
              type="date"
              value={offerValidUntil}
              onChange={(e) => setOfferValidUntil(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
          </div>
          <Button type="submit" size="sm">
            Issue admission offer
          </Button>
        </form>

        <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] leading-[18px]">
              <thead className="bg-[#F4F6F3] text-[#5D676E] border-b border-[#D5DBD7]">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">Candidate</th>
                  <th className="text-left px-4 py-3 font-semibold">Programme</th>
                  <th className="text-left px-4 py-3 font-semibold">Identity KYC</th>
                  <th className="text-left px-4 py-3 font-semibold">Valid until</th>
                  <th className="text-left px-4 py-3 font-semibold">Status</th>
                  <th className="text-right px-4 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {(offersData.data || []).map((off: any) => (
                  <tr key={off.id}>
                    <td className="px-4 py-3 font-semibold text-[#22272B]">{off.applicant_name}</td>
                    <td className="px-4 py-3">{off.program_code}</td>
                    <td className="px-4 py-3">
                      {off.identity_verified_at_ist ? (
                        <Badge variant="success">Verified</Badge>
                      ) : (
                        <Button size="sm" variant="quiet" onClick={() => verifyId(off.id)}>
                          Verify KYC
                        </Button>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs">{off.valid_until_ist || '—'}</td>
                    <td className="px-4 py-3">
                      <Badge variant={off.status === 'accepted' ? 'success' : 'info'}>{off.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      {off.status === 'issued' && (
                        <Button size="sm" variant="secondary" onClick={() => decide(off.id, 'accepted')}>
                          Accept offer
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="quiet"
                        onClick={() => onPrintPdf({ report_code: 'offer_letter', offer_id: off.id })}
                      >
                        Print offer PDF
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // TAB 16: EVALUATION (crm_evaluation_round, crm_evaluation_score)
  // =========================================================================
  if (activeTab === 'evaluation') {
    const addRound = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        const res = await fetch('/api/v1/admission-crm/evaluations/rounds', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            program_id: roundProgId || undefined,
            seq: Number(roundSeq),
            name: roundName,
            max_score: Number(roundMax),
            weightage: Number(roundWeight),
          }),
        });
        const b = await res.json();
        if (!res.ok) throw new Error(b.message || 'Failed to add round');
        setRoundName('');
        notify('Evaluation round added.');
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    const recordScore = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        const res = await fetch('/api/v1/admission-crm/evaluations/scores', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            round_id: scoreRoundId,
            form_response_id: scoreAppId,
            score: Number(scoreValue),
            result: scoreResult,
          }),
        });
        const b = await res.json();
        if (!res.ok) throw new Error(b.message || 'Failed to save score');
        notify(`Score saved. Weighted aggregate evaluated score: ${b.aggregate_evaluated_score}`);
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    return (
      <div className="space-y-6" data-testid="crm-evaluation-panel">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <form onSubmit={addRound} className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#22272B]">
              Multi-Round Applicant Evaluation — Configure round
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                type="text"
                placeholder="Round name (e.g. Written Test / GD / Interview)"
                value={roundName}
                onChange={(e) => setRoundName(e.target.value)}
                className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs"
              />
              <select
                value={roundProgId}
                onChange={(e) => setRoundProgId(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
              >
                <option value="">All programmes</option>
                {(options?.programs || []).map((pr: any) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.code}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-4 gap-2">
              <input
                type="number"
                min={1}
                value={roundSeq}
                onChange={(e) => setRoundSeq(e.target.value)}
                placeholder="Seq"
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
              />
              <input
                type="number"
                min={1}
                value={roundMax}
                onChange={(e) => setRoundMax(e.target.value)}
                placeholder="Max score"
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
              />
              <input
                type="number"
                min={0}
                max={100}
                value={roundWeight}
                onChange={(e) => setRoundWeight(e.target.value)}
                placeholder="Weight %"
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
              />
              <Button type="submit" size="sm">
                Add round
              </Button>
            </div>
          </form>

          <form onSubmit={recordScore} className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#22272B]">Score applicant in evaluation round</h3>
            <div className="grid grid-cols-2 gap-2">
              <select
                required
                value={scoreRoundId}
                onChange={(e) => setScoreRoundId(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
              >
                <option value="">Select round</option>
                {(evaluationsData.rounds || []).map((r: any) => (
                  <option key={r.id} value={r.id}>
                    #{r.seq} {r.name} (Max {r.max_score}, Wt {r.weightage}%)
                  </option>
                ))}
              </select>
              <select
                required
                value={scoreAppId}
                onChange={(e) => setScoreAppId(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
              >
                <option value="">Select application</option>
                {applicationsList.map((a: any) => (
                  <option key={a.id} value={a.id}>
                    {a.applicant_name} (#{a.id})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                value={scoreValue}
                onChange={(e) => setScoreValue(e.target.value)}
                placeholder="Score"
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
              />
              <select
                value={scoreResult}
                onChange={(e) => setScoreResult(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
              >
                <option value="pass">Pass</option>
                <option value="pending">Pending</option>
                <option value="fail">Fail</option>
                <option value="absent">Absent</option>
              </select>
              <Button type="submit" size="sm">
                Record score
              </Button>
            </div>
          </form>
        </div>

        <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] leading-[18px]">
              <thead className="bg-[#F4F6F3] text-[#5D676E] border-b border-[#D5DBD7]">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">Applicant</th>
                  <th className="text-left px-4 py-3 font-semibold">Round</th>
                  <th className="text-right px-4 py-3 font-semibold">Round score</th>
                  <th className="text-right px-4 py-3 font-semibold">Weightage</th>
                  <th className="text-left px-4 py-3 font-semibold">Result</th>
                  <th className="text-right px-4 py-3 font-semibold">Weighted total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {(evaluationsData.scores || []).map((s: any) => (
                  <tr key={`${s.round_id}-${s.form_response_id}`}>
                    <td className="px-4 py-3 font-semibold text-[#22272B]">{s.applicant_name}</td>
                    <td className="px-4 py-3">
                      Round {s.round_seq}: {s.round_name}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {s.score} / {s.max_score}
                    </td>
                    <td className="px-4 py-3 text-right">{s.weightage}%</td>
                    <td className="px-4 py-3">
                      <Badge variant={s.result === 'pass' ? 'success' : 'attention'}>{s.result}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-[#1E3A5F]">
                      {s.aggregate_evaluated_score ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
