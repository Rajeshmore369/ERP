-- =====================================================================
-- 0028_outcomes.sql
-- Reason:
-- 1. Add additive active/inactive toggle column (is_active BOOLEAN NOT NULL DEFAULT true)
--    on department_mission for "Edit and Active/Inactive - On Department Wise Mission".
-- 2. Add additive justification column (justification TEXT) on peo_mission_map for
--    "Establish Justification For Mapping PEO with Mission - On PEO and Mission Mapping".
-- 3. Add additive nullable attainment_level SMALLINT and pct_students NUMERIC(5,2) on
--    attainment_result so computed CO/PO/PSO attainment snapshots persist both the numeric
--    attainment score (0.00..3.00) in `value` and the programme/year range band level &
--    student attainment percentage for gap and matrix reports.
-- 4. Register all outcomes.* permissions in the permission catalog.
-- =====================================================================

ALTER TABLE department_mission
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE peo_mission_map
  ADD COLUMN IF NOT EXISTS justification TEXT;

ALTER TABLE attainment_result
  ADD COLUMN IF NOT EXISTS attainment_level SMALLINT,
  ADD COLUMN IF NOT EXISTS pct_students NUMERIC(5,2);

INSERT INTO permission (module, action, code) VALUES
  ('outcomes.program_outcome', 'view', 'outcomes.program_outcome.view'),
  ('outcomes.program_outcome', 'create', 'outcomes.program_outcome.create'),
  ('outcomes.program_outcome', 'update', 'outcomes.program_outcome.update'),
  ('outcomes.program_outcome', 'delete', 'outcomes.program_outcome.delete'),
  ('outcomes.program_outcome', 'export', 'outcomes.program_outcome.export'),
  ('outcomes.program_outcome', 'import', 'outcomes.program_outcome.import'),

  ('outcomes.program_educational_objective', 'view', 'outcomes.program_educational_objective.view'),
  ('outcomes.program_educational_objective', 'create', 'outcomes.program_educational_objective.create'),
  ('outcomes.program_educational_objective', 'update', 'outcomes.program_educational_objective.update'),
  ('outcomes.program_educational_objective', 'delete', 'outcomes.program_educational_objective.delete'),
  ('outcomes.program_educational_objective', 'export', 'outcomes.program_educational_objective.export'),
  ('outcomes.program_educational_objective', 'import', 'outcomes.program_educational_objective.import'),

  ('outcomes.department_mission', 'view', 'outcomes.department_mission.view'),
  ('outcomes.department_mission', 'create', 'outcomes.department_mission.create'),
  ('outcomes.department_mission', 'update', 'outcomes.department_mission.update'),
  ('outcomes.department_mission', 'delete', 'outcomes.department_mission.delete'),
  ('outcomes.department_mission', 'export', 'outcomes.department_mission.export'),
  ('outcomes.department_mission', 'import', 'outcomes.department_mission.import'),

  ('outcomes.peo_mission_map', 'view', 'outcomes.peo_mission_map.view'),
  ('outcomes.peo_mission_map', 'create', 'outcomes.peo_mission_map.create'),
  ('outcomes.peo_mission_map', 'update', 'outcomes.peo_mission_map.update'),
  ('outcomes.peo_mission_map', 'delete', 'outcomes.peo_mission_map.delete'),
  ('outcomes.peo_mission_map', 'export', 'outcomes.peo_mission_map.export'),
  ('outcomes.peo_mission_map', 'import', 'outcomes.peo_mission_map.import'),

  ('outcomes.competency', 'view', 'outcomes.competency.view'),
  ('outcomes.competency', 'create', 'outcomes.competency.create'),
  ('outcomes.competency', 'update', 'outcomes.competency.update'),
  ('outcomes.competency', 'delete', 'outcomes.competency.delete'),
  ('outcomes.competency', 'export', 'outcomes.competency.export'),
  ('outcomes.competency', 'import', 'outcomes.competency.import'),

  ('outcomes.performance_indicator', 'view', 'outcomes.performance_indicator.view'),
  ('outcomes.performance_indicator', 'create', 'outcomes.performance_indicator.create'),
  ('outcomes.performance_indicator', 'update', 'outcomes.performance_indicator.update'),
  ('outcomes.performance_indicator', 'delete', 'outcomes.performance_indicator.delete'),
  ('outcomes.performance_indicator', 'export', 'outcomes.performance_indicator.export'),
  ('outcomes.performance_indicator', 'import', 'outcomes.performance_indicator.import'),

  ('outcomes.course_outcome', 'view', 'outcomes.course_outcome.view'),
  ('outcomes.course_outcome', 'create', 'outcomes.course_outcome.create'),
  ('outcomes.course_outcome', 'update', 'outcomes.course_outcome.update'),
  ('outcomes.course_outcome', 'delete', 'outcomes.course_outcome.delete'),
  ('outcomes.course_outcome', 'export', 'outcomes.course_outcome.export'),
  ('outcomes.course_outcome', 'import', 'outcomes.course_outcome.import'),

  ('outcomes.co_po_map', 'view', 'outcomes.co_po_map.view'),
  ('outcomes.co_po_map', 'create', 'outcomes.co_po_map.create'),
  ('outcomes.co_po_map', 'update', 'outcomes.co_po_map.update'),
  ('outcomes.co_po_map', 'delete', 'outcomes.co_po_map.delete'),
  ('outcomes.co_po_map', 'export', 'outcomes.co_po_map.export'),
  ('outcomes.co_po_map', 'import', 'outcomes.co_po_map.import'),

  ('outcomes.unit_co_map', 'view', 'outcomes.unit_co_map.view'),
  ('outcomes.unit_co_map', 'create', 'outcomes.unit_co_map.create'),
  ('outcomes.unit_co_map', 'update', 'outcomes.unit_co_map.update'),
  ('outcomes.unit_co_map', 'delete', 'outcomes.unit_co_map.delete'),
  ('outcomes.unit_co_map', 'export', 'outcomes.unit_co_map.export'),

  ('outcomes.attainment_rule', 'view', 'outcomes.attainment_rule.view'),
  ('outcomes.attainment_rule', 'create', 'outcomes.attainment_rule.create'),
  ('outcomes.attainment_rule', 'update', 'outcomes.attainment_rule.update'),
  ('outcomes.attainment_rule', 'delete', 'outcomes.attainment_rule.delete'),
  ('outcomes.attainment_rule', 'export', 'outcomes.attainment_rule.export'),

  ('outcomes.attainment_result', 'view', 'outcomes.attainment_result.view'),
  ('outcomes.attainment_result', 'create', 'outcomes.attainment_result.create'),
  ('outcomes.attainment_result', 'update', 'outcomes.attainment_result.update'),
  ('outcomes.attainment_result', 'delete', 'outcomes.attainment_result.delete'),
  ('outcomes.attainment_result', 'export', 'outcomes.attainment_result.export'),

  ('outcomes.obe_setting', 'view', 'outcomes.obe_setting.view'),
  ('outcomes.obe_setting', 'create', 'outcomes.obe_setting.create'),
  ('outcomes.obe_setting', 'update', 'outcomes.obe_setting.update'),
  ('outcomes.obe_setting', 'delete', 'outcomes.obe_setting.delete'),
  ('outcomes.obe_setting', 'export', 'outcomes.obe_setting.export'),

  ('outcomes.settings', 'configure', 'outcomes.settings.configure')
ON CONFLICT (module, action) DO NOTHING;
