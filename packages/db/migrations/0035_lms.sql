-- =====================================================================
-- 0035_lms.sql
-- Reason:
-- 1. Expand lms_content.kind CHECK constraint to support 'audio' alongside
--    video, file/document, url/link, and test/quiz content types required by
--    Prompt 29 ("Add Content Type - Audio / Video / File / URL / Test"), and
--    validate lms_content.approval_status states.
-- 2. Add targeted indexes and partial/composite uniqueness indexes across
--    module-owned LMS tables for fast course builders, approvals, learner
--    rosters, 3-attempt assessment tracking, collaboration, and 16 reports.
-- 3. Enforce Business Rule 1 ("Content goes live only after approval when the
--    college has approvers") at the PostgreSQL layer as defense-in-depth
--    alongside the NestJS service.
-- 4. Register all lms.* permissions (including .approve and .import) in the
--    platform permission catalog.
-- =====================================================================

ALTER TABLE lms_content
  DROP CONSTRAINT IF EXISTS lms_content_kind_check;

ALTER TABLE lms_content
  ADD CONSTRAINT lms_content_kind_check
  CHECK (kind IN ('audio', 'video', 'document', 'file', 'link', 'url', 'quiz', 'test', 'assignment', 'live_class'));

ALTER TABLE lms_content
  DROP CONSTRAINT IF EXISTS lms_content_approval_status_check;

ALTER TABLE lms_content
  ADD CONSTRAINT lms_content_approval_status_check
  CHECK (approval_status IN ('draft', 'in_progress', 'pending', 'approved', 'change_requested'));

-- Indexes for LMS queries, rosters, collaboration, and reports
CREATE INDEX IF NOT EXISTS idx_lms_course_inst_vis_pub
  ON lms_course (institution_id, visibility, is_published);
CREATE INDEX IF NOT EXISTS idx_lms_course_owner
  ON lms_course (owner_id);
CREATE INDEX IF NOT EXISTS idx_lms_course_offering
  ON lms_course (offering_id);
CREATE INDEX IF NOT EXISTS idx_lms_module_course_seq
  ON lms_module (lms_course_id, seq);
CREATE INDEX IF NOT EXISTS idx_lms_content_module_seq
  ON lms_content (module_id, seq);
CREATE INDEX IF NOT EXISTS idx_lms_content_approval_status
  ON lms_content (institution_id, approval_status);
CREATE INDEX IF NOT EXISTS idx_lms_enrollment_course
  ON lms_enrollment (lms_course_id);
CREATE INDEX IF NOT EXISTS idx_lms_enrollment_person
  ON lms_enrollment (person_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_lms_enrollment_course_external
  ON lms_enrollment (lms_course_id, external_learner_id)
  WHERE external_learner_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_lms_progress_content
  ON lms_progress (content_id);
CREATE INDEX IF NOT EXISTS idx_lms_collaborator_employee
  ON lms_collaborator (employee_id);
CREATE INDEX IF NOT EXISTS idx_lms_discussion_course_created
  ON lms_discussion (lms_course_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_lms_content_review_content_decided
  ON lms_content_review (content_id, decided_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_lms_rating_course
  ON lms_rating (lms_course_id);
CREATE INDEX IF NOT EXISTS idx_badge_award_person
  ON badge_award (institution_id, person_id);
CREATE INDEX IF NOT EXISTS idx_lms_collab_req_sender_status
  ON lms_collaboration_request (sender_institution_id, status);
CREATE INDEX IF NOT EXISTS idx_lms_collab_req_receiver_status
  ON lms_collaboration_request (receiver_institution_id, status);
CREATE INDEX IF NOT EXISTS idx_lms_unit_syllabus_unit
  ON lms_unit_syllabus_link (syllabus_unit_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_lms_course_assignment_course_person
  ON lms_course_assignment (lms_course_id, person_id);
CREATE INDEX IF NOT EXISTS idx_lms_course_assignment_instructor
  ON lms_course_assignment (instructor_id);

-- Defense-in-depth: Business Rule 1 — Content goes live ('approved') only after
-- approval in lms_content_review when the college has active LMS approvers.
CREATE OR REPLACE FUNCTION enforce_lms_content_approval()
RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE
  v_has_approvers BOOLEAN;
  v_latest_decision TEXT;
BEGIN
  IF NEW.approval_status = 'approved' THEN
    -- Preserve sequence-only reordering of already-approved content
    IF TG_OP = 'UPDATE'
       AND OLD.approval_status = 'approved'
       AND NEW.title IS NOT DISTINCT FROM OLD.title
       AND NEW.kind IS NOT DISTINCT FROM OLD.kind
       AND NEW.file_id IS NOT DISTINCT FROM OLD.file_id
       AND NEW.url IS NOT DISTINCT FROM OLD.url
       AND NEW.exam_paper_id IS NOT DISTINCT FROM OLD.exam_paper_id THEN
      RETURN NEW;
    END IF;

    SELECT EXISTS (
      SELECT 1
      FROM approver_assignment aa
      WHERE aa.institution_id = NEW.institution_id
        AND aa.module_code = 'lms'
        AND aa.is_active = true
    ) INTO v_has_approvers;

    IF v_has_approvers THEN
      SELECT r.decision
        INTO v_latest_decision
      FROM lms_content_review r
      WHERE r.content_id = NEW.id
        AND r.institution_id = NEW.institution_id
      ORDER BY r.decided_at DESC, r.id DESC
      LIMIT 1;

      IF v_latest_decision IS DISTINCT FROM 'approved' THEN
        RAISE EXCEPTION 'LMS_APPROVAL_REQUIRED: Content "%" cannot go live without approver approval when the college has active LMS approvers',
          NEW.title;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_lms_content_approval ON lms_content;
CREATE TRIGGER trg_enforce_lms_content_approval
  BEFORE INSERT OR UPDATE ON lms_content
  FOR EACH ROW
  EXECUTE FUNCTION enforce_lms_content_approval();

-- Register LMS permissions
INSERT INTO permission (module, action, code) VALUES
  ('lms.lms_course', 'view', 'lms.lms_course.view'),
  ('lms.lms_course', 'create', 'lms.lms_course.create'),
  ('lms.lms_course', 'update', 'lms.lms_course.update'),
  ('lms.lms_course', 'delete', 'lms.lms_course.delete'),
  ('lms.lms_course', 'export', 'lms.lms_course.export'),
  ('lms.lms_course', 'import', 'lms.lms_course.import'),

  ('lms.lms_module', 'view', 'lms.lms_module.view'),
  ('lms.lms_module', 'create', 'lms.lms_module.create'),
  ('lms.lms_module', 'update', 'lms.lms_module.update'),
  ('lms.lms_module', 'delete', 'lms.lms_module.delete'),
  ('lms.lms_module', 'export', 'lms.lms_module.export'),

  ('lms.lms_content', 'view', 'lms.lms_content.view'),
  ('lms.lms_content', 'create', 'lms.lms_content.create'),
  ('lms.lms_content', 'update', 'lms.lms_content.update'),
  ('lms.lms_content', 'delete', 'lms.lms_content.delete'),
  ('lms.lms_content', 'export', 'lms.lms_content.export'),
  ('lms.lms_content', 'import', 'lms.lms_content.import'),
  ('lms.lms_content', 'approve', 'lms.lms_content.approve'),

  ('lms.lms_enrollment', 'view', 'lms.lms_enrollment.view'),
  ('lms.lms_enrollment', 'create', 'lms.lms_enrollment.create'),
  ('lms.lms_enrollment', 'update', 'lms.lms_enrollment.update'),
  ('lms.lms_enrollment', 'delete', 'lms.lms_enrollment.delete'),
  ('lms.lms_enrollment', 'export', 'lms.lms_enrollment.export'),
  ('lms.lms_enrollment', 'import', 'lms.lms_enrollment.import'),

  ('lms.lms_progress', 'view', 'lms.lms_progress.view'),
  ('lms.lms_progress', 'create', 'lms.lms_progress.create'),
  ('lms.lms_progress', 'update', 'lms.lms_progress.update'),
  ('lms.lms_progress', 'delete', 'lms.lms_progress.delete'),
  ('lms.lms_progress', 'export', 'lms.lms_progress.export'),

  ('lms.lms_collaborator', 'view', 'lms.lms_collaborator.view'),
  ('lms.lms_collaborator', 'create', 'lms.lms_collaborator.create'),
  ('lms.lms_collaborator', 'update', 'lms.lms_collaborator.update'),
  ('lms.lms_collaborator', 'delete', 'lms.lms_collaborator.delete'),
  ('lms.lms_collaborator', 'export', 'lms.lms_collaborator.export'),

  ('lms.lms_discussion', 'view', 'lms.lms_discussion.view'),
  ('lms.lms_discussion', 'create', 'lms.lms_discussion.create'),
  ('lms.lms_discussion', 'update', 'lms.lms_discussion.update'),
  ('lms.lms_discussion', 'delete', 'lms.lms_discussion.delete'),
  ('lms.lms_discussion', 'export', 'lms.lms_discussion.export'),

  ('lms.lms_content_review', 'view', 'lms.lms_content_review.view'),
  ('lms.lms_content_review', 'create', 'lms.lms_content_review.create'),
  ('lms.lms_content_review', 'update', 'lms.lms_content_review.update'),
  ('lms.lms_content_review', 'delete', 'lms.lms_content_review.delete'),
  ('lms.lms_content_review', 'export', 'lms.lms_content_review.export'),
  ('lms.lms_content_review', 'approve', 'lms.lms_content_review.approve'),

  ('lms.lms_rating', 'view', 'lms.lms_rating.view'),
  ('lms.lms_rating', 'create', 'lms.lms_rating.create'),
  ('lms.lms_rating', 'update', 'lms.lms_rating.update'),
  ('lms.lms_rating', 'delete', 'lms.lms_rating.delete'),
  ('lms.lms_rating', 'export', 'lms.lms_rating.export'),

  ('lms.badge_award', 'view', 'lms.badge_award.view'),
  ('lms.badge_award', 'create', 'lms.badge_award.create'),
  ('lms.badge_award', 'update', 'lms.badge_award.update'),
  ('lms.badge_award', 'delete', 'lms.badge_award.delete'),
  ('lms.badge_award', 'export', 'lms.badge_award.export'),

  ('lms.lms_collaboration_request', 'view', 'lms.lms_collaboration_request.view'),
  ('lms.lms_collaboration_request', 'create', 'lms.lms_collaboration_request.create'),
  ('lms.lms_collaboration_request', 'update', 'lms.lms_collaboration_request.update'),
  ('lms.lms_collaboration_request', 'delete', 'lms.lms_collaboration_request.delete'),
  ('lms.lms_collaboration_request', 'export', 'lms.lms_collaboration_request.export'),
  ('lms.lms_collaboration_request', 'approve', 'lms.lms_collaboration_request.approve'),

  ('lms.lms_unit_syllabus_link', 'view', 'lms.lms_unit_syllabus_link.view'),
  ('lms.lms_unit_syllabus_link', 'create', 'lms.lms_unit_syllabus_link.create'),
  ('lms.lms_unit_syllabus_link', 'update', 'lms.lms_unit_syllabus_link.update'),
  ('lms.lms_unit_syllabus_link', 'delete', 'lms.lms_unit_syllabus_link.delete'),
  ('lms.lms_unit_syllabus_link', 'export', 'lms.lms_unit_syllabus_link.export'),

  ('lms.lms_course_assignment', 'view', 'lms.lms_course_assignment.view'),
  ('lms.lms_course_assignment', 'create', 'lms.lms_course_assignment.create'),
  ('lms.lms_course_assignment', 'update', 'lms.lms_course_assignment.update'),
  ('lms.lms_course_assignment', 'delete', 'lms.lms_course_assignment.delete'),
  ('lms.lms_course_assignment', 'export', 'lms.lms_course_assignment.export'),
  ('lms.lms_course_assignment', 'import', 'lms.lms_course_assignment.import'),

  ('lms.settings', 'configure', 'lms.settings.configure')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
