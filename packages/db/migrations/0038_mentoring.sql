-- =====================================================================
-- 0038_mentoring.sql
-- Reason:
-- 1. Extend mentoring_meeting with optional/defaulted columns required by
--    Prompt 32 feature points while keeping all schema_v2.sql columns intact:
--    - meeting_link TEXT for "Meeting Link" and Student Web "Join Meeting"
--    - file_ids BIGINT[] for meeting "Attachments" and "Attachment View and
--      Recent-to-Old Meeting Order in Mentoring Meetings Report"
--    - question_ids BIGINT[] for "Add Question to the Meeting", "Add/ Remove
--      Questions", and "Mentoring Module – Add and Remove Meeting Questions
--      in Mobile App Enhancement" prior to student responses
--    - term_id BIGINT REFERENCES term(id) for "Semester-wise Filtering
--      Clarification in Mentoring Reports"
-- 2. Extend mentee_transfer with optional reason TEXT and
--    workflow_instance_id BIGINT REFERENCES workflow_instance(id) so
--    "Approve/Decline Mentee(s)" and "Transfer Mentees Requests" integrate
--    with the shared workflow engine (workflow_definition, workflow_instance,
--    workflow_action, approver_assignment).
-- 3. Add targeted indexes on mentor_assignment, mentoring_meeting,
--    mentoring_participant, mentoring_question, mentoring_response,
--    mentoring_guideline, and mentee_transfer.
-- 4. Register all mentoring.* permissions (including .approve and .import)
--    in the platform permission catalog.
-- =====================================================================

ALTER TABLE mentoring_meeting
  ADD COLUMN IF NOT EXISTS meeting_link TEXT,
  ADD COLUMN IF NOT EXISTS file_ids BIGINT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS question_ids BIGINT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS term_id BIGINT REFERENCES term(id);

ALTER TABLE mentee_transfer
  ADD COLUMN IF NOT EXISTS reason TEXT,
  ADD COLUMN IF NOT EXISTS workflow_instance_id BIGINT REFERENCES workflow_instance(id);

CREATE INDEX IF NOT EXISTS idx_mentor_assignment_inst_mentor_dates
  ON mentor_assignment (institution_id, mentor_id, to_date, from_date DESC);

CREATE INDEX IF NOT EXISTS idx_mentor_assignment_inst_student_dates
  ON mentor_assignment (institution_id, student_id, to_date, from_date DESC);

CREATE INDEX IF NOT EXISTS idx_mentoring_meeting_inst_held
  ON mentoring_meeting (institution_id, held_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_mentoring_meeting_mentor
  ON mentoring_meeting (mentor_id, held_at DESC);

CREATE INDEX IF NOT EXISTS idx_mentoring_meeting_term
  ON mentoring_meeting (term_id)
  WHERE term_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_mentoring_participant_student
  ON mentoring_participant (student_id);

CREATE INDEX IF NOT EXISTS idx_mentoring_question_inst_active_kind
  ON mentoring_question (institution_id, is_active, kind);

CREATE INDEX IF NOT EXISTS idx_mentoring_response_student
  ON mentoring_response (student_id, meeting_id);

CREATE INDEX IF NOT EXISTS idx_mentoring_response_question
  ON mentoring_response (question_id);

CREATE INDEX IF NOT EXISTS idx_mentoring_guideline_inst_kind
  ON mentoring_guideline (institution_id, kind);

CREATE INDEX IF NOT EXISTS idx_mentee_transfer_inst_status_req
  ON mentee_transfer (institution_id, status, requested_at DESC);

CREATE INDEX IF NOT EXISTS idx_mentee_transfer_student
  ON mentee_transfer (student_id, requested_at DESC);

CREATE INDEX IF NOT EXISTS idx_mentee_transfer_mentors
  ON mentee_transfer (from_mentor_id, to_mentor_id);

INSERT INTO permission (module, action, code) VALUES
  ('mentoring.mentor_assignment', 'view', 'mentoring.mentor_assignment.view'),
  ('mentoring.mentor_assignment', 'create', 'mentoring.mentor_assignment.create'),
  ('mentoring.mentor_assignment', 'update', 'mentoring.mentor_assignment.update'),
  ('mentoring.mentor_assignment', 'delete', 'mentoring.mentor_assignment.delete'),
  ('mentoring.mentor_assignment', 'export', 'mentoring.mentor_assignment.export'),
  ('mentoring.mentor_assignment', 'import', 'mentoring.mentor_assignment.import'),
  ('mentoring.mentor_assignment', 'approve', 'mentoring.mentor_assignment.approve'),

  ('mentoring.mentoring_meeting', 'view', 'mentoring.mentoring_meeting.view'),
  ('mentoring.mentoring_meeting', 'create', 'mentoring.mentoring_meeting.create'),
  ('mentoring.mentoring_meeting', 'update', 'mentoring.mentoring_meeting.update'),
  ('mentoring.mentoring_meeting', 'delete', 'mentoring.mentoring_meeting.delete'),
  ('mentoring.mentoring_meeting', 'export', 'mentoring.mentoring_meeting.export'),
  ('mentoring.mentoring_meeting', 'import', 'mentoring.mentoring_meeting.import'),

  ('mentoring.mentoring_participant', 'view', 'mentoring.mentoring_participant.view'),
  ('mentoring.mentoring_participant', 'create', 'mentoring.mentoring_participant.create'),
  ('mentoring.mentoring_participant', 'update', 'mentoring.mentoring_participant.update'),
  ('mentoring.mentoring_participant', 'delete', 'mentoring.mentoring_participant.delete'),
  ('mentoring.mentoring_participant', 'export', 'mentoring.mentoring_participant.export'),
  ('mentoring.mentoring_participant', 'import', 'mentoring.mentoring_participant.import'),

  ('mentoring.mentoring_question', 'view', 'mentoring.mentoring_question.view'),
  ('mentoring.mentoring_question', 'create', 'mentoring.mentoring_question.create'),
  ('mentoring.mentoring_question', 'update', 'mentoring.mentoring_question.update'),
  ('mentoring.mentoring_question', 'delete', 'mentoring.mentoring_question.delete'),
  ('mentoring.mentoring_question', 'export', 'mentoring.mentoring_question.export'),
  ('mentoring.mentoring_question', 'import', 'mentoring.mentoring_question.import'),

  ('mentoring.mentoring_response', 'view', 'mentoring.mentoring_response.view'),
  ('mentoring.mentoring_response', 'create', 'mentoring.mentoring_response.create'),
  ('mentoring.mentoring_response', 'update', 'mentoring.mentoring_response.update'),
  ('mentoring.mentoring_response', 'delete', 'mentoring.mentoring_response.delete'),
  ('mentoring.mentoring_response', 'export', 'mentoring.mentoring_response.export'),
  ('mentoring.mentoring_response', 'import', 'mentoring.mentoring_response.import'),

  ('mentoring.mentoring_guideline', 'view', 'mentoring.mentoring_guideline.view'),
  ('mentoring.mentoring_guideline', 'create', 'mentoring.mentoring_guideline.create'),
  ('mentoring.mentoring_guideline', 'update', 'mentoring.mentoring_guideline.update'),
  ('mentoring.mentoring_guideline', 'delete', 'mentoring.mentoring_guideline.delete'),
  ('mentoring.mentoring_guideline', 'export', 'mentoring.mentoring_guideline.export'),
  ('mentoring.mentoring_guideline', 'import', 'mentoring.mentoring_guideline.import'),

  ('mentoring.mentee_transfer', 'view', 'mentoring.mentee_transfer.view'),
  ('mentoring.mentee_transfer', 'create', 'mentoring.mentee_transfer.create'),
  ('mentoring.mentee_transfer', 'update', 'mentoring.mentee_transfer.update'),
  ('mentoring.mentee_transfer', 'delete', 'mentoring.mentee_transfer.delete'),
  ('mentoring.mentee_transfer', 'export', 'mentoring.mentee_transfer.export'),
  ('mentoring.mentee_transfer', 'import', 'mentoring.mentee_transfer.import'),
  ('mentoring.mentee_transfer', 'approve', 'mentoring.mentee_transfer.approve'),

  ('mentoring.settings', 'configure', 'mentoring.settings.configure'),
  ('mentoring.settings', 'approve', 'mentoring.settings.approve')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
