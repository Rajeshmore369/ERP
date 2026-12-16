-- =====================================================================
-- 0018_admissions.sql
-- Reason:
-- 1. Add is_active BOOLEAN NOT NULL DEFAULT true to batch and section
--    (matching department.is_active and program.is_active from 0008)
--    to support Admissions -> Groups "Mark as Active" and
--    "Program Group (Semester/Year) Inactivation" without breaking
--    existing inserts or queries.
-- 2. Register blood_group and nationality lookup_list entries for
--    configurable Blood Group (A+, A-, etc.) and Nationality dropdowns.
-- 3. Register all admissions module permissions in the permission
--    catalog across all module-owned and managed resources, including
--    intake override and workflow approve actions.
-- =====================================================================

ALTER TABLE batch ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE section ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

INSERT INTO lookup_list (code, module_code, name, hierarchical) VALUES
  ('blood_group', 'admissions', 'Blood groups', false),
  ('nationality', 'admissions', 'Nationalities', false)
ON CONFLICT (code) DO NOTHING;

INSERT INTO permission (module, action, code) VALUES
  ('admissions.guardian', 'view', 'admissions.guardian.view'),
  ('admissions.guardian', 'create', 'admissions.guardian.create'),
  ('admissions.guardian', 'update', 'admissions.guardian.update'),
  ('admissions.guardian', 'delete', 'admissions.guardian.delete'),
  ('admissions.guardian', 'export', 'admissions.guardian.export'),

  ('admissions.form_category', 'view', 'admissions.form_category.view'),
  ('admissions.form_category', 'create', 'admissions.form_category.create'),
  ('admissions.form_category', 'update', 'admissions.form_category.update'),
  ('admissions.form_category', 'delete', 'admissions.form_category.delete'),
  ('admissions.form_category', 'export', 'admissions.form_category.export'),

  ('admissions.form_status_def', 'view', 'admissions.form_status_def.view'),
  ('admissions.form_status_def', 'create', 'admissions.form_status_def.create'),
  ('admissions.form_status_def', 'update', 'admissions.form_status_def.update'),
  ('admissions.form_status_def', 'delete', 'admissions.form_status_def.delete'),
  ('admissions.form_status_def', 'export', 'admissions.form_status_def.export'),

  ('admissions.merit_list', 'view', 'admissions.merit_list.view'),
  ('admissions.merit_list', 'create', 'admissions.merit_list.create'),
  ('admissions.merit_list', 'update', 'admissions.merit_list.update'),
  ('admissions.merit_list', 'delete', 'admissions.merit_list.delete'),
  ('admissions.merit_list', 'export', 'admissions.merit_list.export'),

  ('admissions.merit_list_entry', 'view', 'admissions.merit_list_entry.view'),
  ('admissions.merit_list_entry', 'create', 'admissions.merit_list_entry.create'),
  ('admissions.merit_list_entry', 'update', 'admissions.merit_list_entry.update'),
  ('admissions.merit_list_entry', 'delete', 'admissions.merit_list_entry.delete'),
  ('admissions.merit_list_entry', 'export', 'admissions.merit_list_entry.export'),

  ('admissions.intake_capacity', 'view', 'admissions.intake_capacity.view'),
  ('admissions.intake_capacity', 'create', 'admissions.intake_capacity.create'),
  ('admissions.intake_capacity', 'update', 'admissions.intake_capacity.update'),
  ('admissions.intake_capacity', 'delete', 'admissions.intake_capacity.delete'),
  ('admissions.intake_capacity', 'export', 'admissions.intake_capacity.export'),
  ('admissions.intake_capacity', 'override', 'admissions.intake_capacity.override'),
  ('admissions.intake_capacity', 'approve', 'admissions.intake_capacity.approve'),

  ('admissions.student_subgroup', 'view', 'admissions.student_subgroup.view'),
  ('admissions.student_subgroup', 'create', 'admissions.student_subgroup.create'),
  ('admissions.student_subgroup', 'update', 'admissions.student_subgroup.update'),
  ('admissions.student_subgroup', 'delete', 'admissions.student_subgroup.delete'),
  ('admissions.student_subgroup', 'export', 'admissions.student_subgroup.export'),

  ('admissions.student_subgroup_member', 'view', 'admissions.student_subgroup_member.view'),
  ('admissions.student_subgroup_member', 'create', 'admissions.student_subgroup_member.create'),
  ('admissions.student_subgroup_member', 'update', 'admissions.student_subgroup_member.update'),
  ('admissions.student_subgroup_member', 'delete', 'admissions.student_subgroup_member.delete'),
  ('admissions.student_subgroup_member', 'export', 'admissions.student_subgroup_member.export'),

  ('admissions.student_status_history', 'view', 'admissions.student_status_history.view'),
  ('admissions.student_status_history', 'create', 'admissions.student_status_history.create'),
  ('admissions.student_status_history', 'update', 'admissions.student_status_history.update'),
  ('admissions.student_status_history', 'delete', 'admissions.student_status_history.delete'),
  ('admissions.student_status_history', 'export', 'admissions.student_status_history.export'),

  ('admissions.otp_challenge', 'view', 'admissions.otp_challenge.view'),
  ('admissions.otp_challenge', 'create', 'admissions.otp_challenge.create'),
  ('admissions.otp_challenge', 'update', 'admissions.otp_challenge.update'),
  ('admissions.otp_challenge', 'delete', 'admissions.otp_challenge.delete'),
  ('admissions.otp_challenge', 'export', 'admissions.otp_challenge.export'),

  ('admissions.profile_template', 'view', 'admissions.profile_template.view'),
  ('admissions.profile_template', 'create', 'admissions.profile_template.create'),
  ('admissions.profile_template', 'update', 'admissions.profile_template.update'),
  ('admissions.profile_template', 'delete', 'admissions.profile_template.delete'),
  ('admissions.profile_template', 'export', 'admissions.profile_template.export'),

  ('admissions.profile_change_request', 'view', 'admissions.profile_change_request.view'),
  ('admissions.profile_change_request', 'create', 'admissions.profile_change_request.create'),
  ('admissions.profile_change_request', 'update', 'admissions.profile_change_request.update'),
  ('admissions.profile_change_request', 'delete', 'admissions.profile_change_request.delete'),
  ('admissions.profile_change_request', 'export', 'admissions.profile_change_request.export'),
  ('admissions.profile_change_request', 'approve', 'admissions.profile_change_request.approve'),

  ('admissions.form_assignment', 'view', 'admissions.form_assignment.view'),
  ('admissions.form_assignment', 'create', 'admissions.form_assignment.create'),
  ('admissions.form_assignment', 'update', 'admissions.form_assignment.update'),
  ('admissions.form_assignment', 'delete', 'admissions.form_assignment.delete'),
  ('admissions.form_assignment', 'export', 'admissions.form_assignment.export'),

  ('admissions.api_secret_key', 'view', 'admissions.api_secret_key.view'),
  ('admissions.api_secret_key', 'create', 'admissions.api_secret_key.create'),
  ('admissions.api_secret_key', 'update', 'admissions.api_secret_key.update'),
  ('admissions.api_secret_key', 'delete', 'admissions.api_secret_key.delete'),
  ('admissions.api_secret_key', 'export', 'admissions.api_secret_key.export'),

  ('admissions.api_allowed_origin', 'view', 'admissions.api_allowed_origin.view'),
  ('admissions.api_allowed_origin', 'create', 'admissions.api_allowed_origin.create'),
  ('admissions.api_allowed_origin', 'update', 'admissions.api_allowed_origin.update'),
  ('admissions.api_allowed_origin', 'delete', 'admissions.api_allowed_origin.delete'),
  ('admissions.api_allowed_origin', 'export', 'admissions.api_allowed_origin.export'),

  ('admissions.student', 'view', 'admissions.student.view'),
  ('admissions.student', 'create', 'admissions.student.create'),
  ('admissions.student', 'update', 'admissions.student.update'),
  ('admissions.student', 'delete', 'admissions.student.delete'),
  ('admissions.student', 'export', 'admissions.student.export'),
  ('admissions.student', 'import', 'admissions.student.import'),

  ('admissions.form_definition', 'view', 'admissions.form_definition.view'),
  ('admissions.form_definition', 'create', 'admissions.form_definition.create'),
  ('admissions.form_definition', 'update', 'admissions.form_definition.update'),
  ('admissions.form_definition', 'delete', 'admissions.form_definition.delete'),
  ('admissions.form_definition', 'export', 'admissions.form_definition.export'),

  ('admissions.form_response', 'view', 'admissions.form_response.view'),
  ('admissions.form_response', 'create', 'admissions.form_response.create'),
  ('admissions.form_response', 'update', 'admissions.form_response.update'),
  ('admissions.form_response', 'delete', 'admissions.form_response.delete'),
  ('admissions.form_response', 'export', 'admissions.form_response.export'),
  ('admissions.form_response', 'approve', 'admissions.form_response.approve'),

  ('admissions.person_document', 'view', 'admissions.person_document.view'),
  ('admissions.person_document', 'create', 'admissions.person_document.create'),
  ('admissions.person_document', 'update', 'admissions.person_document.update'),
  ('admissions.person_document', 'delete', 'admissions.person_document.delete'),
  ('admissions.person_document', 'export', 'admissions.person_document.export'),
  ('admissions.person_document', 'approve', 'admissions.person_document.approve'),

  ('admissions.settings', 'configure', 'admissions.settings.configure'),
  ('admissions.settings', 'approve', 'admissions.settings.approve')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
