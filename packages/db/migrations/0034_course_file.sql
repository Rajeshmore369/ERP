-- =====================================================================
-- 0034_course_file.sql
-- Reason:
-- 1. Add targeted indexes on course_file_template, course_file_template_item,
--    course_file, and course_file_entry, including a unique index on
--    (course_file_id, item_id) so per-item uploads/notes upsert cleanly.
-- 2. Enforce the Course File Business Rule at the PostgreSQL layer as
--    defense-in-depth alongside the NestJS service:
--    "A course file is complete when every required item has a report or
--    upload; completion issues a certificate."
-- 3. Register all course_file.* permissions in the permission catalog.
-- =====================================================================

CREATE INDEX IF NOT EXISTS idx_course_file_template_active
  ON course_file_template (institution_id, is_active);
CREATE INDEX IF NOT EXISTS idx_course_file_template_item_template_seq
  ON course_file_template_item (template_id, seq);
CREATE INDEX IF NOT EXISTS idx_course_file_offering_status
  ON course_file (institution_id, offering_id, status);
CREATE INDEX IF NOT EXISTS idx_course_file_in_charge
  ON course_file (in_charge_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_course_file_entry_file_item
  ON course_file_entry (course_file_id, item_id);

-- Defense-in-depth: Business Rule 1 — every required item must have a generated report
-- (needs_upload = false AND report_code IS NOT NULL) or an uploaded file (entry.file_id IS NOT NULL)
-- before a course_file can be marked completed/submitted/verified, and completion requires a certificate.
CREATE OR REPLACE FUNCTION enforce_course_file_completion()
RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE
  v_total_items INT;
  v_missing_title TEXT;
BEGIN
  IF NEW.completed_at IS NOT NULL OR NEW.status IN ('submitted', 'verified') THEN
    SELECT COUNT(*)::int
      INTO v_total_items
    FROM course_file_template_item ti
    WHERE ti.template_id = NEW.template_id;

    IF COALESCE(v_total_items, 0) = 0 THEN
      RAISE EXCEPTION 'COURSE_FILE_INCOMPLETE: Template id % has no items configured', NEW.template_id;
    END IF;

    SELECT ti.title
      INTO v_missing_title
    FROM course_file_template_item ti
    LEFT JOIN course_file_entry cfe
      ON cfe.course_file_id = NEW.id
     AND cfe.item_id = ti.id
    WHERE ti.template_id = NEW.template_id
      AND (ti.needs_upload = true OR ti.report_code IS NULL OR btrim(ti.report_code) = '')
      AND cfe.file_id IS NULL
    ORDER BY ti.seq ASC, ti.id ASC
    LIMIT 1;

    IF v_missing_title IS NOT NULL THEN
      RAISE EXCEPTION 'COURSE_FILE_INCOMPLETE: Required item "%" is missing an uploaded file', v_missing_title;
    END IF;

    IF NEW.certificate_file_id IS NULL THEN
      RAISE EXCEPTION 'CERTIFICATE_REQUIRED_ON_COMPLETION: Completing course file id % must issue a completion certificate', NEW.id;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_course_file_completion ON course_file;
CREATE TRIGGER trg_enforce_course_file_completion
  BEFORE INSERT OR UPDATE ON course_file
  FOR EACH ROW
  EXECUTE FUNCTION enforce_course_file_completion();

INSERT INTO permission (module, action, code) VALUES
  ('course_file.course_file_template', 'view', 'course_file.course_file_template.view'),
  ('course_file.course_file_template', 'create', 'course_file.course_file_template.create'),
  ('course_file.course_file_template', 'update', 'course_file.course_file_template.update'),
  ('course_file.course_file_template', 'delete', 'course_file.course_file_template.delete'),
  ('course_file.course_file_template', 'export', 'course_file.course_file_template.export'),
  ('course_file.course_file_template', 'import', 'course_file.course_file_template.import'),

  ('course_file.course_file_template_item', 'view', 'course_file.course_file_template_item.view'),
  ('course_file.course_file_template_item', 'create', 'course_file.course_file_template_item.create'),
  ('course_file.course_file_template_item', 'update', 'course_file.course_file_template_item.update'),
  ('course_file.course_file_template_item', 'delete', 'course_file.course_file_template_item.delete'),
  ('course_file.course_file_template_item', 'export', 'course_file.course_file_template_item.export'),
  ('course_file.course_file_template_item', 'import', 'course_file.course_file_template_item.import'),

  ('course_file.course_file', 'view', 'course_file.course_file.view'),
  ('course_file.course_file', 'create', 'course_file.course_file.create'),
  ('course_file.course_file', 'update', 'course_file.course_file.update'),
  ('course_file.course_file', 'delete', 'course_file.course_file.delete'),
  ('course_file.course_file', 'export', 'course_file.course_file.export'),
  ('course_file.course_file', 'import', 'course_file.course_file.import'),
  ('course_file.course_file', 'approve', 'course_file.course_file.approve'),

  ('course_file.course_file_entry', 'view', 'course_file.course_file_entry.view'),
  ('course_file.course_file_entry', 'create', 'course_file.course_file_entry.create'),
  ('course_file.course_file_entry', 'update', 'course_file.course_file_entry.update'),
  ('course_file.course_file_entry', 'delete', 'course_file.course_file_entry.delete'),
  ('course_file.course_file_entry', 'export', 'course_file.course_file_entry.export'),

  ('course_file.settings', 'configure', 'course_file.settings.configure')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
