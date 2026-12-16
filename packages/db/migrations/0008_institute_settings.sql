-- =====================================================================
-- 0008_institute_settings.sql
-- Add is_active flags to department and program for Institute Settings module
-- Ensure permission table has code column and register institute_settings permissions
-- =====================================================================

ALTER TABLE department ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE program ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

-- Ensure permission table has code column
ALTER TABLE permission ADD COLUMN IF NOT EXISTS code TEXT;

-- Register module permissions
INSERT INTO permission (module, action, code) VALUES
  ('institute_settings.institution_profile', 'view', 'institute_settings.institution_profile.view'),
  ('institute_settings.institution_profile', 'create', 'institute_settings.institution_profile.create'),
  ('institute_settings.institution_profile', 'update', 'institute_settings.institution_profile.update'),
  ('institute_settings.institution_profile', 'delete', 'institute_settings.institution_profile.delete'),
  ('institute_settings.institution_profile', 'export', 'institute_settings.institution_profile.export'),
  ('institute_settings.campus_building', 'view', 'institute_settings.campus_building.view'),
  ('institute_settings.campus_building', 'create', 'institute_settings.campus_building.create'),
  ('institute_settings.campus_building', 'update', 'institute_settings.campus_building.update'),
  ('institute_settings.campus_building', 'delete', 'institute_settings.campus_building.delete'),
  ('institute_settings.campus_building', 'export', 'institute_settings.campus_building.export'),
  ('institute_settings.settings', 'configure', 'institute_settings.settings.configure'),
  ('institute_settings.settings', 'approve', 'institute_settings.settings.approve'),
  ('institute_settings.department', 'view', 'institute_settings.department.view'),
  ('institute_settings.department', 'create', 'institute_settings.department.create'),
  ('institute_settings.department', 'update', 'institute_settings.department.update'),
  ('institute_settings.department', 'delete', 'institute_settings.department.delete'),
  ('institute_settings.department', 'export', 'institute_settings.department.export'),
  ('institute_settings.program', 'view', 'institute_settings.program.view'),
  ('institute_settings.program', 'create', 'institute_settings.program.create'),
  ('institute_settings.program', 'update', 'institute_settings.program.update'),
  ('institute_settings.program', 'delete', 'institute_settings.program.delete'),
  ('institute_settings.program', 'export', 'institute_settings.program.export'),
  ('institute_settings.academic_year', 'view', 'institute_settings.academic_year.view'),
  ('institute_settings.academic_year', 'create', 'institute_settings.academic_year.create'),
  ('institute_settings.academic_year', 'update', 'institute_settings.academic_year.update'),
  ('institute_settings.academic_year', 'delete', 'institute_settings.academic_year.delete')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
