-- =====================================================================
-- 0023_website_integration.sql
-- Reason:
-- 1. Widen website_widget_kind_check on website_widget so all 11 Website
--    Integration feature points in Prompt 17 have first-class widget kinds
--    while preserving every existing kind used by previous modules:
--      existing: grievance_portal, lms_login, alumni_portal, news_events,
--                feedback_analysis, online_admission, enquiry_form, results,
--                notices, crm_web_widget, placement_openings
--      added:    online_courses, faculty_profile, committee_meetings,
--                caste_discrimination_portal, library_opac
-- 2. Register website_integration.* permissions for website_widget,
--    api_allowed_origin, imports, exports, and settings configuration.
-- =====================================================================

ALTER TABLE website_widget DROP CONSTRAINT IF EXISTS website_widget_kind_check;

ALTER TABLE website_widget ADD CONSTRAINT website_widget_kind_check
  CHECK (kind IN (
    'grievance_portal',
    'lms_login',
    'alumni_portal',
    'news_events',
    'feedback_analysis',
    'online_courses',
    'faculty_profile',
    'committee_meetings',
    'caste_discrimination_portal',
    'library_opac',
    'online_admission',
    'enquiry_form',
    'results',
    'notices',
    'crm_web_widget',
    'placement_openings'
  ));

INSERT INTO permission (module, action, code) VALUES
  ('website_integration.website_widget', 'view', 'website_integration.website_widget.view'),
  ('website_integration.website_widget', 'create', 'website_integration.website_widget.create'),
  ('website_integration.website_widget', 'update', 'website_integration.website_widget.update'),
  ('website_integration.website_widget', 'delete', 'website_integration.website_widget.delete'),
  ('website_integration.website_widget', 'export', 'website_integration.website_widget.export'),
  ('website_integration.website_widget', 'import', 'website_integration.website_widget.import'),

  ('website_integration.api_allowed_origin', 'view', 'website_integration.api_allowed_origin.view'),
  ('website_integration.api_allowed_origin', 'create', 'website_integration.api_allowed_origin.create'),
  ('website_integration.api_allowed_origin', 'update', 'website_integration.api_allowed_origin.update'),
  ('website_integration.api_allowed_origin', 'delete', 'website_integration.api_allowed_origin.delete'),
  ('website_integration.api_allowed_origin', 'export', 'website_integration.api_allowed_origin.export'),
  ('website_integration.api_allowed_origin', 'import', 'website_integration.api_allowed_origin.import'),

  ('website_integration.settings', 'configure', 'website_integration.settings.configure')
ON CONFLICT (module, action) DO NOTHING;
