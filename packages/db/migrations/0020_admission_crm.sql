-- =====================================================================
-- 0020_admission_crm.sql
-- Reason:
-- 1. Register 'crm_funnel_stage' in lookup_list alongside existing
--    'lead_source' so colleges can configure customizable conversion
--    funnel stages in lookup_value (Conversion Funnel Stage Configuration).
-- 2. Register all admission_crm permissions in the permission catalog
--    across all module-owned resources, bulk import actions, offer/settings
--    approval actions, and settings configuration.
-- All tables (admission_enquiry, crm_raw_lead, crm_publisher,
-- crm_activity, crm_campaign, crm_sequence, crm_assignment_rule,
-- crm_team, crm_team_member, enquiry_followup, crm_sequence_step,
-- crm_sequence_enrollment, admission_offer, crm_call, crm_workflow,
-- crm_query, crm_evaluation_round, crm_evaluation_score, website_widget,
-- plus shared tables) already exist in schema_v2.sql with tenant_isolation
-- RLS enabled, and module_catalog already has ('admission_crm',
-- 'Admission CRM', 'administration', '{admissions,sms_panel}', NULL, false).
-- =====================================================================

INSERT INTO lookup_list (code, module_code, name, hierarchical) VALUES
  ('crm_funnel_stage', 'admission_crm', 'Conversion funnel stages', false)
ON CONFLICT (code) DO NOTHING;

INSERT INTO permission (module, action, code) VALUES
  ('admission_crm.admission_enquiry', 'view', 'admission_crm.admission_enquiry.view'),
  ('admission_crm.admission_enquiry', 'create', 'admission_crm.admission_enquiry.create'),
  ('admission_crm.admission_enquiry', 'update', 'admission_crm.admission_enquiry.update'),
  ('admission_crm.admission_enquiry', 'delete', 'admission_crm.admission_enquiry.delete'),
  ('admission_crm.admission_enquiry', 'export', 'admission_crm.admission_enquiry.export'),
  ('admission_crm.admission_enquiry', 'import', 'admission_crm.admission_enquiry.import'),

  ('admission_crm.crm_raw_lead', 'view', 'admission_crm.crm_raw_lead.view'),
  ('admission_crm.crm_raw_lead', 'create', 'admission_crm.crm_raw_lead.create'),
  ('admission_crm.crm_raw_lead', 'update', 'admission_crm.crm_raw_lead.update'),
  ('admission_crm.crm_raw_lead', 'delete', 'admission_crm.crm_raw_lead.delete'),
  ('admission_crm.crm_raw_lead', 'export', 'admission_crm.crm_raw_lead.export'),
  ('admission_crm.crm_raw_lead', 'import', 'admission_crm.crm_raw_lead.import'),

  ('admission_crm.crm_publisher', 'view', 'admission_crm.crm_publisher.view'),
  ('admission_crm.crm_publisher', 'create', 'admission_crm.crm_publisher.create'),
  ('admission_crm.crm_publisher', 'update', 'admission_crm.crm_publisher.update'),
  ('admission_crm.crm_publisher', 'delete', 'admission_crm.crm_publisher.delete'),
  ('admission_crm.crm_publisher', 'export', 'admission_crm.crm_publisher.export'),

  ('admission_crm.crm_activity', 'view', 'admission_crm.crm_activity.view'),
  ('admission_crm.crm_activity', 'create', 'admission_crm.crm_activity.create'),
  ('admission_crm.crm_activity', 'update', 'admission_crm.crm_activity.update'),
  ('admission_crm.crm_activity', 'delete', 'admission_crm.crm_activity.delete'),
  ('admission_crm.crm_activity', 'export', 'admission_crm.crm_activity.export'),

  ('admission_crm.crm_campaign', 'view', 'admission_crm.crm_campaign.view'),
  ('admission_crm.crm_campaign', 'create', 'admission_crm.crm_campaign.create'),
  ('admission_crm.crm_campaign', 'update', 'admission_crm.crm_campaign.update'),
  ('admission_crm.crm_campaign', 'delete', 'admission_crm.crm_campaign.delete'),
  ('admission_crm.crm_campaign', 'export', 'admission_crm.crm_campaign.export'),

  ('admission_crm.crm_sequence', 'view', 'admission_crm.crm_sequence.view'),
  ('admission_crm.crm_sequence', 'create', 'admission_crm.crm_sequence.create'),
  ('admission_crm.crm_sequence', 'update', 'admission_crm.crm_sequence.update'),
  ('admission_crm.crm_sequence', 'delete', 'admission_crm.crm_sequence.delete'),
  ('admission_crm.crm_sequence', 'export', 'admission_crm.crm_sequence.export'),

  ('admission_crm.crm_assignment_rule', 'view', 'admission_crm.crm_assignment_rule.view'),
  ('admission_crm.crm_assignment_rule', 'create', 'admission_crm.crm_assignment_rule.create'),
  ('admission_crm.crm_assignment_rule', 'update', 'admission_crm.crm_assignment_rule.update'),
  ('admission_crm.crm_assignment_rule', 'delete', 'admission_crm.crm_assignment_rule.delete'),
  ('admission_crm.crm_assignment_rule', 'export', 'admission_crm.crm_assignment_rule.export'),

  ('admission_crm.crm_team', 'view', 'admission_crm.crm_team.view'),
  ('admission_crm.crm_team', 'create', 'admission_crm.crm_team.create'),
  ('admission_crm.crm_team', 'update', 'admission_crm.crm_team.update'),
  ('admission_crm.crm_team', 'delete', 'admission_crm.crm_team.delete'),
  ('admission_crm.crm_team', 'export', 'admission_crm.crm_team.export'),

  ('admission_crm.crm_team_member', 'view', 'admission_crm.crm_team_member.view'),
  ('admission_crm.crm_team_member', 'create', 'admission_crm.crm_team_member.create'),
  ('admission_crm.crm_team_member', 'update', 'admission_crm.crm_team_member.update'),
  ('admission_crm.crm_team_member', 'delete', 'admission_crm.crm_team_member.delete'),
  ('admission_crm.crm_team_member', 'export', 'admission_crm.crm_team_member.export'),

  ('admission_crm.enquiry_followup', 'view', 'admission_crm.enquiry_followup.view'),
  ('admission_crm.enquiry_followup', 'create', 'admission_crm.enquiry_followup.create'),
  ('admission_crm.enquiry_followup', 'update', 'admission_crm.enquiry_followup.update'),
  ('admission_crm.enquiry_followup', 'delete', 'admission_crm.enquiry_followup.delete'),
  ('admission_crm.enquiry_followup', 'export', 'admission_crm.enquiry_followup.export'),

  ('admission_crm.crm_sequence_step', 'view', 'admission_crm.crm_sequence_step.view'),
  ('admission_crm.crm_sequence_step', 'create', 'admission_crm.crm_sequence_step.create'),
  ('admission_crm.crm_sequence_step', 'update', 'admission_crm.crm_sequence_step.update'),
  ('admission_crm.crm_sequence_step', 'delete', 'admission_crm.crm_sequence_step.delete'),
  ('admission_crm.crm_sequence_step', 'export', 'admission_crm.crm_sequence_step.export'),

  ('admission_crm.crm_sequence_enrollment', 'view', 'admission_crm.crm_sequence_enrollment.view'),
  ('admission_crm.crm_sequence_enrollment', 'create', 'admission_crm.crm_sequence_enrollment.create'),
  ('admission_crm.crm_sequence_enrollment', 'update', 'admission_crm.crm_sequence_enrollment.update'),
  ('admission_crm.crm_sequence_enrollment', 'delete', 'admission_crm.crm_sequence_enrollment.delete'),
  ('admission_crm.crm_sequence_enrollment', 'export', 'admission_crm.crm_sequence_enrollment.export'),

  ('admission_crm.admission_offer', 'view', 'admission_crm.admission_offer.view'),
  ('admission_crm.admission_offer', 'create', 'admission_crm.admission_offer.create'),
  ('admission_crm.admission_offer', 'update', 'admission_crm.admission_offer.update'),
  ('admission_crm.admission_offer', 'delete', 'admission_crm.admission_offer.delete'),
  ('admission_crm.admission_offer', 'export', 'admission_crm.admission_offer.export'),
  ('admission_crm.admission_offer', 'approve', 'admission_crm.admission_offer.approve'),

  ('admission_crm.crm_call', 'view', 'admission_crm.crm_call.view'),
  ('admission_crm.crm_call', 'create', 'admission_crm.crm_call.create'),
  ('admission_crm.crm_call', 'update', 'admission_crm.crm_call.update'),
  ('admission_crm.crm_call', 'delete', 'admission_crm.crm_call.delete'),
  ('admission_crm.crm_call', 'export', 'admission_crm.crm_call.export'),

  ('admission_crm.crm_workflow', 'view', 'admission_crm.crm_workflow.view'),
  ('admission_crm.crm_workflow', 'create', 'admission_crm.crm_workflow.create'),
  ('admission_crm.crm_workflow', 'update', 'admission_crm.crm_workflow.update'),
  ('admission_crm.crm_workflow', 'delete', 'admission_crm.crm_workflow.delete'),
  ('admission_crm.crm_workflow', 'export', 'admission_crm.crm_workflow.export'),

  ('admission_crm.crm_query', 'view', 'admission_crm.crm_query.view'),
  ('admission_crm.crm_query', 'create', 'admission_crm.crm_query.create'),
  ('admission_crm.crm_query', 'update', 'admission_crm.crm_query.update'),
  ('admission_crm.crm_query', 'delete', 'admission_crm.crm_query.delete'),
  ('admission_crm.crm_query', 'export', 'admission_crm.crm_query.export'),

  ('admission_crm.crm_evaluation_round', 'view', 'admission_crm.crm_evaluation_round.view'),
  ('admission_crm.crm_evaluation_round', 'create', 'admission_crm.crm_evaluation_round.create'),
  ('admission_crm.crm_evaluation_round', 'update', 'admission_crm.crm_evaluation_round.update'),
  ('admission_crm.crm_evaluation_round', 'delete', 'admission_crm.crm_evaluation_round.delete'),
  ('admission_crm.crm_evaluation_round', 'export', 'admission_crm.crm_evaluation_round.export'),

  ('admission_crm.crm_evaluation_score', 'view', 'admission_crm.crm_evaluation_score.view'),
  ('admission_crm.crm_evaluation_score', 'create', 'admission_crm.crm_evaluation_score.create'),
  ('admission_crm.crm_evaluation_score', 'update', 'admission_crm.crm_evaluation_score.update'),
  ('admission_crm.crm_evaluation_score', 'delete', 'admission_crm.crm_evaluation_score.delete'),
  ('admission_crm.crm_evaluation_score', 'export', 'admission_crm.crm_evaluation_score.export'),

  ('admission_crm.website_widget', 'view', 'admission_crm.website_widget.view'),
  ('admission_crm.website_widget', 'create', 'admission_crm.website_widget.create'),
  ('admission_crm.website_widget', 'update', 'admission_crm.website_widget.update'),
  ('admission_crm.website_widget', 'delete', 'admission_crm.website_widget.delete'),
  ('admission_crm.website_widget', 'export', 'admission_crm.website_widget.export'),

  ('admission_crm.report_definition', 'view', 'admission_crm.report_definition.view'),
  ('admission_crm.report_definition', 'create', 'admission_crm.report_definition.create'),
  ('admission_crm.report_definition', 'update', 'admission_crm.report_definition.update'),
  ('admission_crm.report_definition', 'delete', 'admission_crm.report_definition.delete'),
  ('admission_crm.report_definition', 'export', 'admission_crm.report_definition.export'),

  ('admission_crm.settings', 'configure', 'admission_crm.settings.configure'),
  ('admission_crm.settings', 'approve', 'admission_crm.settings.approve')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
