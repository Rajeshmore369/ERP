-- =====================================================================
-- 0013_employee_registration.sql
-- Reason: Register all employee_registration module permissions in the
-- permission catalog (all 11 module-owned resources, shared employee
-- directory resource, settings configure, and workflow approve actions).
-- All tables and columns already exist in schema_v2.sql with RLS enabled.
-- =====================================================================

INSERT INTO permission (module, action, code) VALUES
  ('employee_registration.employee', 'view', 'employee_registration.employee.view'),
  ('employee_registration.employee', 'create', 'employee_registration.employee.create'),
  ('employee_registration.employee', 'update', 'employee_registration.employee.update'),
  ('employee_registration.employee', 'delete', 'employee_registration.employee.delete'),
  ('employee_registration.employee', 'export', 'employee_registration.employee.export'),
  ('employee_registration.employee', 'import', 'employee_registration.employee.import'),

  ('employee_registration.employee_institution_link', 'view', 'employee_registration.employee_institution_link.view'),
  ('employee_registration.employee_institution_link', 'create', 'employee_registration.employee_institution_link.create'),
  ('employee_registration.employee_institution_link', 'update', 'employee_registration.employee_institution_link.update'),
  ('employee_registration.employee_institution_link', 'delete', 'employee_registration.employee_institution_link.delete'),
  ('employee_registration.employee_institution_link', 'export', 'employee_registration.employee_institution_link.export'),

  ('employee_registration.lifecycle_checklist', 'view', 'employee_registration.lifecycle_checklist.view'),
  ('employee_registration.lifecycle_checklist', 'create', 'employee_registration.lifecycle_checklist.create'),
  ('employee_registration.lifecycle_checklist', 'update', 'employee_registration.lifecycle_checklist.update'),
  ('employee_registration.lifecycle_checklist', 'delete', 'employee_registration.lifecycle_checklist.delete'),
  ('employee_registration.lifecycle_checklist', 'export', 'employee_registration.lifecycle_checklist.export'),

  ('employee_registration.employee_document_request', 'view', 'employee_registration.employee_document_request.view'),
  ('employee_registration.employee_document_request', 'create', 'employee_registration.employee_document_request.create'),
  ('employee_registration.employee_document_request', 'update', 'employee_registration.employee_document_request.update'),
  ('employee_registration.employee_document_request', 'delete', 'employee_registration.employee_document_request.delete'),
  ('employee_registration.employee_document_request', 'export', 'employee_registration.employee_document_request.export'),

  ('employee_registration.incident_report', 'view', 'employee_registration.incident_report.view'),
  ('employee_registration.incident_report', 'create', 'employee_registration.incident_report.create'),
  ('employee_registration.incident_report', 'update', 'employee_registration.incident_report.update'),
  ('employee_registration.incident_report', 'delete', 'employee_registration.incident_report.delete'),
  ('employee_registration.incident_report', 'export', 'employee_registration.incident_report.export'),

  ('employee_registration.disciplinary_case', 'view', 'employee_registration.disciplinary_case.view'),
  ('employee_registration.disciplinary_case', 'create', 'employee_registration.disciplinary_case.create'),
  ('employee_registration.disciplinary_case', 'update', 'employee_registration.disciplinary_case.update'),
  ('employee_registration.disciplinary_case', 'delete', 'employee_registration.disciplinary_case.delete'),
  ('employee_registration.disciplinary_case', 'export', 'employee_registration.disciplinary_case.export'),

  ('employee_registration.health_checkup', 'view', 'employee_registration.health_checkup.view'),
  ('employee_registration.health_checkup', 'create', 'employee_registration.health_checkup.create'),
  ('employee_registration.health_checkup', 'update', 'employee_registration.health_checkup.update'),
  ('employee_registration.health_checkup', 'delete', 'employee_registration.health_checkup.delete'),
  ('employee_registration.health_checkup', 'export', 'employee_registration.health_checkup.export'),
  ('employee_registration.health_checkup', 'import', 'employee_registration.health_checkup.import'),

  ('employee_registration.hr_policy', 'view', 'employee_registration.hr_policy.view'),
  ('employee_registration.hr_policy', 'create', 'employee_registration.hr_policy.create'),
  ('employee_registration.hr_policy', 'update', 'employee_registration.hr_policy.update'),
  ('employee_registration.hr_policy', 'delete', 'employee_registration.hr_policy.delete'),
  ('employee_registration.hr_policy', 'export', 'employee_registration.hr_policy.export'),
  ('employee_registration.hr_policy', 'approve', 'employee_registration.hr_policy.approve'),

  ('employee_registration.policy_acknowledgement', 'view', 'employee_registration.policy_acknowledgement.view'),
  ('employee_registration.policy_acknowledgement', 'create', 'employee_registration.policy_acknowledgement.create'),
  ('employee_registration.policy_acknowledgement', 'update', 'employee_registration.policy_acknowledgement.update'),
  ('employee_registration.policy_acknowledgement', 'delete', 'employee_registration.policy_acknowledgement.delete'),
  ('employee_registration.policy_acknowledgement', 'export', 'employee_registration.policy_acknowledgement.export'),

  ('employee_registration.employee_lifecycle_task', 'view', 'employee_registration.employee_lifecycle_task.view'),
  ('employee_registration.employee_lifecycle_task', 'create', 'employee_registration.employee_lifecycle_task.create'),
  ('employee_registration.employee_lifecycle_task', 'update', 'employee_registration.employee_lifecycle_task.update'),
  ('employee_registration.employee_lifecycle_task', 'delete', 'employee_registration.employee_lifecycle_task.delete'),
  ('employee_registration.employee_lifecycle_task', 'export', 'employee_registration.employee_lifecycle_task.export'),

  ('employee_registration.recruitment_request', 'view', 'employee_registration.recruitment_request.view'),
  ('employee_registration.recruitment_request', 'create', 'employee_registration.recruitment_request.create'),
  ('employee_registration.recruitment_request', 'update', 'employee_registration.recruitment_request.update'),
  ('employee_registration.recruitment_request', 'delete', 'employee_registration.recruitment_request.delete'),
  ('employee_registration.recruitment_request', 'export', 'employee_registration.recruitment_request.export'),
  ('employee_registration.recruitment_request', 'import', 'employee_registration.recruitment_request.import'),
  ('employee_registration.recruitment_request', 'approve', 'employee_registration.recruitment_request.approve'),

  ('employee_registration.budget_request', 'view', 'employee_registration.budget_request.view'),
  ('employee_registration.budget_request', 'create', 'employee_registration.budget_request.create'),
  ('employee_registration.budget_request', 'update', 'employee_registration.budget_request.update'),
  ('employee_registration.budget_request', 'delete', 'employee_registration.budget_request.delete'),
  ('employee_registration.budget_request', 'export', 'employee_registration.budget_request.export'),
  ('employee_registration.budget_request', 'import', 'employee_registration.budget_request.import'),
  ('employee_registration.budget_request', 'approve', 'employee_registration.budget_request.approve'),

  ('employee_registration.settings', 'configure', 'employee_registration.settings.configure'),
  ('employee_registration.settings', 'approve', 'employee_registration.settings.approve')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
