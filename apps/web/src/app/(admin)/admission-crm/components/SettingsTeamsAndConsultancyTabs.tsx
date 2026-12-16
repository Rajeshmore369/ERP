'use client';

import React, { useState } from 'react';
import { Button, Badge } from '@campus-erp/ui';

interface SettingsTeamsTabsProps {
  activeTab: string;
  options: any;
  settingsData: any;
  whatsAppData: any;
  teamLeadData: { roleTier: string; teams: any[]; counsellorMonitoring: any[] };
  consultanciesData: { overview: any; data: any[] };
  printTemplates: any[];
  onPrintPdf: (payload: Record<string, any>) => Promise<void>;
  onRefresh: () => Promise<void>;
  notify: (msg: string) => void;
  reportError: (msg: string) => void;
}

export function SettingsTeamsAndConsultancyTabs({
  activeTab,
  options,
  settingsData,
  whatsAppData,
  teamLeadData,
  consultanciesData,
  printTemplates,
  onPrintPdf,
  onRefresh,
  notify,
  reportError,
}: SettingsTeamsTabsProps) {
  // Assignment rule form state
  const [ruleName, setRuleName] = useState('');
  const [ruleSourceIds, setRuleSourceIds] = useState<string[]>([]);
  const [ruleProgramIds, setRuleProgramIds] = useState<string[]>([]);
  const [ruleCounsellorIds, setRuleCounsellorIds] = useState<string[]>([]);
  const [ruleStrategy, setRuleStrategy] = useState('round_robin');
  const [rulePriority, setRulePriority] = useState('10');
  const [ruleIsDefault, setRuleIsDefault] = useState(false);

  // Website widget state
  const [widgetTitle, setWidgetTitle] = useState('');

  // Funnel stage & Lead source state
  const [funnelLabel, setFunnelLabel] = useState('');
  const [funnelCanonical, setFunnelCanonical] = useState('qualified');
  const [funnelColour, setFunnelColour] = useState('#1E3A5F');
  const [sourceLabel, setSourceLabel] = useState('');

  // RBAC grant state
  const [rbacUserId, setRbacUserId] = useState('');
  const [rbacRoleLevel, setRbacRoleLevel] = useState('counsellor');

  // Print template editor state
  const [editTmplId, setEditTmplId] = useState('');
  const [editTmplBody, setEditTmplBody] = useState('');

  // WhatsApp template state
  const [waTmplName, setWaTmplName] = useState('');
  const [waTmplBody, setWaTmplBody] = useState(
    'Hello {{applicant_name}}, welcome to {{program_name}} admissions counselling!'
  );

  // Team creation state
  const [teamName, setTeamName] = useState('');
  const [teamLeadUid, setTeamLeadUid] = useState('');
  const [teamMemberUids, setTeamMemberUids] = useState<string[]>([]);

  // Consultancy creation state
  const [consName, setConsName] = useState('');
  const [consCommission, setConsCommission] = useState('6.00');
  const [consCpl, setConsCpl] = useState('0.00');

  const toggleArr = (arr: string[], setArr: React.Dispatch<React.SetStateAction<string[]>>, id: string) => {
    setArr(arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]);
  };

  // =========================================================================
  // TAB 17: SETTINGS (crm_assignment_rule, lookup_value, website_widget, module_setting)
  // =========================================================================
  if (activeTab === 'settings') {
    const s = settingsData?.settings || {};

    const saveGeneralSettings = async (patch: Record<string, any>) => {
      try {
        const res = await fetch('/api/v1/admission-crm/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
        if (!res.ok) throw new Error('Failed to update settings');
        notify('Admission CRM settings updated.');
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    const saveAssignmentRule = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        const res = await fetch('/api/v1/admission-crm/assignment-rules', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: ruleName,
            lead_source_ids: ruleSourceIds,
            program_ids: ruleProgramIds,
            counsellor_user_ids: ruleCounsellorIds,
            strategy: ruleStrategy,
            priority: Number(rulePriority),
            is_default: ruleIsDefault,
          }),
        });
        const b = await res.json();
        if (!res.ok) throw new Error(b.message || 'Failed to save assignment rule');
        setRuleName('');
        setRuleSourceIds([]);
        setRuleProgramIds([]);
        setRuleCounsellorIds([]);
        setRuleIsDefault(false);
        notify('Assignment rule saved.');
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    const markDefaultRule = async (id: string) => {
      try {
        const res = await fetch(`/api/v1/admission-crm/assignment-rules/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ is_default: true }),
        });
        if (!res.ok) throw new Error('Failed to update default rule');
        notify('Default assignment rule updated.');
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    const createWidget = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        const res = await fetch('/api/v1/admission-crm/settings/widgets', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: widgetTitle }),
        });
        const b = await res.json();
        if (!res.ok) throw new Error(b.message || 'Failed to create web widget');
        setWidgetTitle('');
        notify('Website Integration CRM web widget created.');
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    const addFunnelStage = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        const res = await fetch('/api/v1/admission-crm/settings/lookups', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            list_code: 'crm_funnel_stage',
            code: funnelCanonical,
            label: funnelLabel,
            meta: { canonical_stage: funnelCanonical, colour: funnelColour },
          }),
        });
        if (!res.ok) throw new Error('Failed to save funnel stage');
        setFunnelLabel('');
        notify('Conversion funnel stage saved.');
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    const addLeadSource = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        const res = await fetch('/api/v1/admission-crm/settings/lookups', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ list_code: 'lead_source', label: sourceLabel }),
        });
        if (!res.ok) throw new Error('Failed to save lead source');
        setSourceLabel('');
        notify('Lead source added.');
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    const saveRbacGrant = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        const res = await fetch('/api/v1/admission-crm/settings/rbac-grants', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user_id: rbacUserId,
            screen: 'admission_crm.leads',
            role_level: rbacRoleLevel,
          }),
        });
        const b = await res.json();
        if (!res.ok) throw new Error(b.message || 'Failed to save RBAC grant');
        notify('Role-based access control grant saved.');
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    const savePrintTemplate = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!editTmplId) return;
      try {
        const res = await fetch(`/api/v1/admission-crm/print-templates/${editTmplId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ body_html: editTmplBody }),
        });
        if (!res.ok) throw new Error('Failed to update print template');
        notify('Editable print document template updated.');
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    return (
      <div className="space-y-6" data-testid="crm-settings-panel">
        {/* General Settings & Select Multiple Programs in Single Application Form */}
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#22272B]">
            Application form & country code preferences
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="flex items-center gap-2 text-xs font-medium text-[#22272B]">
              <input
                type="checkbox"
                checked={s.allow_multiple_programs_in_application !== false}
                onChange={(e) =>
                  saveGeneralSettings({ allow_multiple_programs_in_application: e.target.checked })
                }
              />
              Select multiple programmes in a single application form
            </label>
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-[#5D676E]">Default auto-apply country code:</span>
              <select
                value={s.default_country_code || '+91'}
                onChange={(e) => saveGeneralSettings({ default_country_code: e.target.value })}
                className="border border-[#D5DBD7] rounded px-2 py-1 bg-white"
              >
                <option value="+91">+91 (India)</option>
                <option value="+971">+971 (UAE)</option>
                <option value="+1">+1 (US/CA)</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-[#22272B]">
              <input
                type="checkbox"
                checked={s.duplicate_owner_in_app_alert !== false}
                onChange={(e) => saveGeneralSettings({ duplicate_owner_in_app_alert: e.target.checked })}
              />
              Notify lead owner automatically on duplicate match
            </label>
          </div>
        </div>

        {/* 1. Website Integration (Web Widget) */}
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#22272B]">1. Website Integration (Web Widget)</h3>
          <form onSubmit={createWidget} className="flex flex-wrap gap-2">
            <input
              required
              type="text"
              placeholder="Widget title (e.g. College Homepage Enquiry Widget)"
              value={widgetTitle}
              onChange={(e) => setWidgetTitle(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs w-72"
            />
            <Button type="submit" size="sm">
              Create web widget
            </Button>
          </form>
          <div className="space-y-3">
            {(settingsData?.widgets || []).map((w: any) => (
              <div key={w.id} className="p-3 border border-[#D5DBD7] rounded bg-[#F4F6F3] text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#22272B]">{w.title}</span>
                  <div className="flex items-center gap-2">
                    <a
                      href={`/public/crm-widget/${w.public_token}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#1E3A5F] underline font-semibold"
                    >
                      Open public widget
                    </a>
                    <Badge variant={w.is_active ? 'success' : 'neutral'}>
                      {w.is_active ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>
                </div>
                <div className="font-mono text-[11px] bg-white p-2 rounded border border-[#D5DBD7] break-all">
                  {w.embed_snippet}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Multiple Lead Sources & Programs in Assignment Rule + Default Assignment Rule */}
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#22272B]">
            Multiple Lead Sources & Programmes in Assignment Rule (with Default Rule fallback)
          </h3>
          <form onSubmit={saveAssignmentRule} className="space-y-3 border-b border-[#F4F6F3] pb-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                required
                type="text"
                placeholder="Assignment rule name *"
                value={ruleName}
                onChange={(e) => setRuleName(e.target.value)}
                className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs"
              />
              <select
                value={ruleStrategy}
                onChange={(e) => setRuleStrategy(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
              >
                <option value="round_robin">Round robin</option>
                <option value="load_balanced">Load balanced</option>
                <option value="fixed">Fixed counsellor</option>
              </select>
              <input
                type="number"
                value={rulePriority}
                onChange={(e) => setRulePriority(e.target.value)}
                placeholder="Priority (1 = highest)"
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
              />
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#22272B]">
                <input
                  type="checkbox"
                  checked={ruleIsDefault}
                  onChange={(e) => setRuleIsDefault(e.target.checked)}
                />
                Set as Default Assignment Rule
              </label>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#5D676E] mb-1">Lead sources (multi-select):</p>
              <div className="flex flex-wrap gap-1.5">
                {(settingsData?.leadSources || options?.leadSources || []).map((ls: any) => (
                  <button
                    key={ls.id}
                    type="button"
                    onClick={() => toggleArr(ruleSourceIds, setRuleSourceIds, String(ls.id))}
                    className={`px-2 py-1 rounded text-xs border ${
                      ruleSourceIds.includes(String(ls.id))
                        ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                        : 'bg-[#F4F6F3] text-[#22272B] border-[#D5DBD7]'
                    }`}
                  >
                    {ls.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#5D676E] mb-1">Programmes (multi-select):</p>
              <div className="flex flex-wrap gap-1.5">
                {(options?.programs || []).map((pr: any) => (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => toggleArr(ruleProgramIds, setRuleProgramIds, String(pr.id))}
                    className={`px-2 py-1 rounded text-xs border ${
                      ruleProgramIds.includes(String(pr.id))
                        ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                        : 'bg-[#F4F6F3] text-[#22272B] border-[#D5DBD7]'
                    }`}
                  >
                    {pr.code}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#5D676E] mb-1">Counsellors (multi-select) *:</p>
              <div className="flex flex-wrap gap-1.5">
                {(options?.counsellors || []).map((c: any) => (
                  <button
                    key={c.user_id}
                    type="button"
                    onClick={() => toggleArr(ruleCounsellorIds, setRuleCounsellorIds, String(c.user_id))}
                    className={`px-2 py-1 rounded text-xs border ${
                      ruleCounsellorIds.includes(String(c.user_id))
                        ? 'bg-[#23362F] text-white border-[#23362F]'
                        : 'bg-[#F4F6F3] text-[#22272B] border-[#D5DBD7]'
                    }`}
                  >
                    {c.full_name}
                  </button>
                ))}
              </div>
            </div>

            <Button type="submit" size="sm">
              Save assignment rule
            </Button>
          </form>

          <div className="space-y-2">
            {(settingsData?.assignmentRules || []).map((r: any) => (
              <div key={r.id} className="p-3 border border-[#D5DBD7] rounded flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-[#22272B]">{r.name}</span> · Priority {r.priority} · Strategy:{' '}
                  <code>{r.strategy}</code> · {r.lead_source_ids?.length || 0} sources ·{' '}
                  {r.program_ids?.length || 0} programmes · {r.counsellor_user_ids?.length || 0} counsellors
                </div>
                <div className="flex items-center gap-2">
                  {r.is_default ? (
                    <Badge variant="attention">Default Rule</Badge>
                  ) : (
                    <Button size="sm" variant="quiet" onClick={() => markDefaultRule(r.id)}>
                      Make default
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Conversion Funnel Stage Configuration & Lead Sources + Role-Based Access Control */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#22272B]">Conversion Funnel Stage Configuration & Lead Sources</h3>
            <form onSubmit={addFunnelStage} className="flex flex-wrap gap-2">
              <input
                required
                type="text"
                placeholder="Custom stage label"
                value={funnelLabel}
                onChange={(e) => setFunnelLabel(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs flex-1"
              />
              <select
                value={funnelCanonical}
                onChange={(e) => setFunnelCanonical(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2 py-1.5 text-xs bg-white"
              >
                <option value="lead">lead</option>
                <option value="qualified">qualified</option>
                <option value="applied">applied</option>
                <option value="offered">offered</option>
                <option value="admitted">admitted</option>
                <option value="dropped">dropped</option>
              </select>
              <input
                type="color"
                value={funnelColour}
                onChange={(e) => setFunnelColour(e.target.value)}
                className="w-9 h-8 border border-[#D5DBD7] rounded"
              />
              <Button type="submit" size="sm">
                Save stage
              </Button>
            </form>

            <form onSubmit={addLeadSource} className="flex gap-2 pt-2 border-t border-[#F4F6F3]">
              <input
                required
                type="text"
                placeholder="New lead source (e.g. Shiksha, Campus Walk-in)"
                value={sourceLabel}
                onChange={(e) => setSourceLabel(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs flex-1"
              />
              <Button type="submit" size="sm" variant="secondary">
                Add source
              </Button>
            </form>
          </div>

          <div className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#22272B]">Role-Based Access Control — Admission CRM</h3>
            <form onSubmit={saveRbacGrant} className="flex flex-wrap gap-2">
              <select
                required
                value={rbacUserId}
                onChange={(e) => setRbacUserId(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white flex-1"
              >
                <option value="">Select staff user</option>
                {(options?.counsellors || []).map((c: any) => (
                  <option key={c.user_id} value={c.user_id}>
                    {c.full_name}
                  </option>
                ))}
              </select>
              <select
                value={rbacRoleLevel}
                onChange={(e) => setRbacRoleLevel(e.target.value)}
                className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
              >
                <option value="counsellor">Counsellor (Own leads only)</option>
                <option value="team_lead">Team Lead (Team leads)</option>
                <option value="admin">CRM Admin (All college leads)</option>
              </select>
              <Button type="submit" size="sm">
                Grant access
              </Button>
            </form>
            <div className="space-y-1.5">
              {(settingsData?.rbacGrants || []).map((g: any) => (
                <div key={g.id} className="text-xs flex justify-between p-2 rounded bg-[#F4F6F3]">
                  <span>{g.user_name || g.role_name || `User #${g.user_id}`}</span>
                  <Badge variant="info">{g.scope?.role_level || 'counsellor'}</Badge>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Editable Document Template Designer */}
        <form onSubmit={savePrintTemplate} className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#22272B]">
            Editable Print & Offer Letter Document Templates (<code>document_template</code>)
          </h3>
          <div className="flex flex-wrap gap-3">
            <select
              value={editTmplId}
              onChange={(e) => {
                const tid = e.target.value;
                setEditTmplId(tid);
                const found = printTemplates.find((t: any) => String(t.id) === tid);
                if (found) setEditTmplBody(found.body_html || '');
              }}
              className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs bg-white w-80"
            >
              <option value="">Select template to customize</option>
              {printTemplates.map((t: any) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.kind})
                </option>
              ))}
            </select>
            <Button type="submit" size="sm" disabled={!editTmplId}>
              Save print template
            </Button>
          </div>
          {editTmplId && (
            <textarea
              rows={3}
              value={editTmplBody}
              onChange={(e) => setEditTmplBody(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded p-2.5 text-xs font-mono"
            />
          )}
        </form>
      </div>
    );
  }

  // =========================================================================
  // TAB 18: SETTINGS - WHATSAPP INTEGRATION (message, message_template, integration_account)
  // =========================================================================
  if (activeTab === 'whatsapp_settings') {
    const an = whatsAppData?.analytics || {};
    const ws = whatsAppData?.settings || {};

    const toggleWaPref = async (patch: Record<string, any>) => {
      try {
        const res = await fetch('/api/v1/admission-crm/settings/whatsapp', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
        if (!res.ok) throw new Error('Failed to save WhatsApp settings');
        notify('WhatsApp Integration settings updated.');
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    const saveWaTemplate = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        const res = await fetch('/api/v1/admission-crm/settings/whatsapp/templates', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: waTmplName, body: waTmplBody, is_approved: true }),
        });
        const b = await res.json();
        if (!res.ok) throw new Error(b.message || 'Failed to save WhatsApp template');
        setWaTmplName('');
        notify('WhatsApp Business template saved.');
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    return (
      <div className="space-y-6" data-testid="crm-whatsapp-settings-panel">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <p className="text-xs text-[#5D676E]">WhatsApp messages sent</p>
            <p className="text-2xl font-bold text-[#22272B] mt-1">{an.total_messages ?? 0}</p>
          </div>
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <p className="text-xs text-[#5D676E]">Delivery rate</p>
            <p className="text-2xl font-bold text-[#1F7A4D] mt-1">{an.delivery_rate_pct ?? 0}%</p>
          </div>
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <p className="text-xs text-[#5D676E]">CRM WhatsApp activities</p>
            <p className="text-2xl font-bold text-[#1E3A5F] mt-1">{an.crm_whatsapp_activities ?? 0}</p>
          </div>
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <p className="text-xs text-[#5D676E]">Credits consumed</p>
            <p className="text-2xl font-bold text-[#22272B] mt-1">{an.credits_used ?? 0}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#22272B]">WhatsApp Business Integration & Automation</h3>
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={ws.auto_welcome_on_new_lead !== false}
                onChange={(e) => toggleWaPref({ auto_welcome_on_new_lead: e.target.checked })}
              />
              Send automated WhatsApp welcome message on new lead capture
            </label>
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={ws.send_offer_letter_alert !== false}
                onChange={(e) => toggleWaPref({ send_offer_letter_alert: e.target.checked })}
              />
              Send WhatsApp alert when provisional admission offer is issued
            </label>
            <div className="pt-2 space-y-2">
              {(whatsAppData?.accounts || []).map((a: any) => (
                <div key={a.id} className="p-2.5 rounded bg-[#F4F6F3] border border-[#D5DBD7] text-xs flex justify-between">
                  <span>Provider: <strong>{a.provider}</strong> ({a.secret_ref})</span>
                  <Badge variant="success">Connected</Badge>
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={saveWaTemplate} className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#22272B]">Add approved WhatsApp template</h3>
            <input
              required
              type="text"
              placeholder="Template name (e.g. UG Counselling Invite)"
              value={waTmplName}
              onChange={(e) => setWaTmplName(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded px-3 py-1.5 text-xs"
            />
            <textarea
              rows={2}
              value={waTmplBody}
              onChange={(e) => setWaTmplBody(e.target.value)}
              className="w-full border border-[#D5DBD7] rounded p-2.5 text-xs"
            />
            <Button type="submit" size="sm">
              Save WhatsApp template
            </Button>
          </form>
        </div>
      </div>
    );
  }

  // =========================================================================
  // TAB 19: TEAM LEAD DASHBOARD (crm_team, crm_team_member, crm_activity)
  // =========================================================================
  if (activeTab === 'team_lead_dashboard') {
    const createTeam = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        const res = await fetch('/api/v1/admission-crm/teams', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: teamName,
            lead_user_id: teamLeadUid || undefined,
            member_user_ids: teamMemberUids,
          }),
        });
        const b = await res.json();
        if (!res.ok) throw new Error(b.message || 'Failed to create team');
        setTeamName('');
        setTeamMemberUids([]);
        notify('Counselling team created.');
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    return (
      <div className="space-y-6" data-testid="crm-team-lead-panel">
        <form onSubmit={createTeam} className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#22272B]">
            Create counselling team (Team leads monitor their team&apos;s leads & activities)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              required
              type="text"
              placeholder="Team name (e.g. Engineering UG Pod)"
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs"
            />
            <select
              value={teamLeadUid}
              onChange={(e) => setTeamLeadUid(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="">Assign Team Lead</option>
              {(options?.counsellors || []).map((c: any) => (
                <option key={c.user_id} value={c.user_id}>
                  {c.full_name}
                </option>
              ))}
            </select>
            <Button type="submit" size="sm">
              Create team
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(options?.counsellors || []).map((c: any) => (
              <button
                key={c.user_id}
                type="button"
                onClick={() => toggleArr(teamMemberUids, setTeamMemberUids, String(c.user_id))}
                className={`px-2 py-1 rounded text-xs border ${
                  teamMemberUids.includes(String(c.user_id))
                    ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                    : 'bg-[#F4F6F3] text-[#22272B] border-[#D5DBD7]'
                }`}
              >
                {c.full_name}
              </button>
            ))}
          </div>
        </form>

        <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#D5DBD7]">
            <h3 className="text-sm font-bold text-[#22272B]">
              Team Lead Dashboard — Counsellor-wise lead & activity monitoring
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] leading-[18px]">
              <thead className="bg-[#F4F6F3] text-[#5D676E] border-b border-[#D5DBD7]">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">Counsellor</th>
                  <th className="text-right px-4 py-3 font-semibold">Assigned leads</th>
                  <th className="text-right px-4 py-3 font-semibold">Qualified</th>
                  <th className="text-right px-4 py-3 font-semibold">Offered</th>
                  <th className="text-right px-4 py-3 font-semibold">Admitted</th>
                  <th className="text-right px-4 py-3 font-semibold">Calls</th>
                  <th className="text-right px-4 py-3 font-semibold">WhatsApp</th>
                  <th className="text-right px-4 py-3 font-semibold">Total activities</th>
                  <th className="text-right px-4 py-3 font-semibold">Conversion %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {(teamLeadData.counsellorMonitoring || []).map((m: any) => (
                  <tr key={m.user_id} className="hover:bg-[#F4F6F3]">
                    <td className="px-4 py-3 font-semibold text-[#22272B]">{m.counsellor_name}</td>
                    <td className="px-4 py-3 text-right">{m.assigned_leads}</td>
                    <td className="px-4 py-3 text-right">{m.qualified_leads}</td>
                    <td className="px-4 py-3 text-right">{m.offered_leads}</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#1F7A4D]">{m.admitted_leads}</td>
                    <td className="px-4 py-3 text-right">{m.call_activities}</td>
                    <td className="px-4 py-3 text-right">{m.whatsapp_activities}</td>
                    <td className="px-4 py-3 text-right font-medium">{m.total_activities}</td>
                    <td className="px-4 py-3 text-right font-bold text-[#1E3A5F]">{m.conversion_pct}%</td>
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
  // TAB 20: CONSULTANCY (crm_publisher where kind IN ('consultancy', 'agent'))
  // =========================================================================
  if (activeTab === 'consultancy') {
    const addCons = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        const res = await fetch('/api/v1/admission-crm/publishers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: consName,
            kind: 'consultancy',
            commission_pct: consCommission,
            cost_per_lead: consCpl,
          }),
        });
        const b = await res.json();
        if (!res.ok) throw new Error(b.message || 'Failed to add consultancy');
        setConsName('');
        notify('Education consultancy partner registered.');
        await onRefresh();
      } catch (err: any) {
        reportError(err.message);
      }
    };

    return (
      <div className="space-y-6" data-testid="crm-consultancy-panel">
        <form onSubmit={addCons} className="bg-white border border-[#D5DBD7] rounded-lg p-5 flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1">Consultancy / Agency name *</label>
            <input
              required
              type="text"
              placeholder="e.g. EduBridge Overseas & Domestic Consultants"
              value={consName}
              onChange={(e) => setConsName(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs w-64"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1">Commission (%)</label>
            <input
              type="text"
              value={consCommission}
              onChange={(e) => setConsCommission(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs w-28"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#22272B] mb-1">Retainer CPL (₹)</label>
            <input
              type="text"
              value={consCpl}
              onChange={(e) => setConsCpl(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs w-28"
            />
          </div>
          <Button type="submit" size="sm">
            Register consultancy
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => onPrintPdf({ report_code: 'consultancy_statement' })}
          >
            Print commission statement PDF
          </Button>
        </form>

        <div className="bg-white border border-[#D5DBD7] rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] leading-[18px]">
              <thead className="bg-[#F4F6F3] text-[#5D676E] border-b border-[#D5DBD7]">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">Consultancy</th>
                  <th className="text-left px-4 py-3 font-semibold">Tracking code</th>
                  <th className="text-right px-4 py-3 font-semibold">Referred leads</th>
                  <th className="text-right px-4 py-3 font-semibold">Verified %</th>
                  <th className="text-right px-4 py-3 font-semibold">Admitted</th>
                  <th className="text-right px-4 py-3 font-semibold">Commission %</th>
                  <th className="text-right px-4 py-3 font-semibold">Est. commission (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5DBD7]">
                {(consultanciesData.data || []).map((c: any) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-semibold text-[#22272B]">{c.name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[#5D676E]">{c.tracking_code}</td>
                    <td className="px-4 py-3 text-right">{c.total_leads}</td>
                    <td className="px-4 py-3 text-right">{c.verified_leads_pct}%</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#1F7A4D]">{c.admitted_leads}</td>
                    <td className="px-4 py-3 text-right">{c.commission_pct || '0.00'}%</td>
                    <td className="px-4 py-3 text-right font-bold text-[#1E3A5F]">
                      ₹{c.estimated_commission_payable}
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
