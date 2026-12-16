-- =====================================================================
-- 0037_peer_learning.sql
-- Reason:
-- 1. Add targeted indexes on peer_post, peer_answer, peer_session, and
--    peer_session_attendee to accelerate Local/Global question feeds,
--    author "My Posts" & "My Answers" queries, accepted-answer lookups,
--    and student-led peer tutoring session rosters for Prompt 31.
-- 2. Register all peer_learning.* permissions in the platform permission
--    catalog (peer_post, peer_answer, peer_session including .approve,
--    peer_session_attendee, and settings.configure).
-- =====================================================================

CREATE INDEX IF NOT EXISTS idx_peer_post_inst_scope_active_created
  ON peer_post (institution_id, scope, is_active, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_peer_post_author
  ON peer_post (institution_id, author_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_peer_post_course
  ON peer_post (course_id)
  WHERE course_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_peer_answer_post_accepted_upvotes
  ON peer_answer (post_id, is_accepted DESC, upvotes DESC, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_peer_answer_author
  ON peer_answer (institution_id, author_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_peer_session_inst_held
  ON peer_session (institution_id, held_at DESC);

CREATE INDEX IF NOT EXISTS idx_peer_session_tutor
  ON peer_session (tutor_student_id);

CREATE INDEX IF NOT EXISTS idx_peer_session_attendee_student
  ON peer_session_attendee (student_id);

INSERT INTO permission (module, action, code) VALUES
  ('peer_learning.peer_post', 'view', 'peer_learning.peer_post.view'),
  ('peer_learning.peer_post', 'create', 'peer_learning.peer_post.create'),
  ('peer_learning.peer_post', 'update', 'peer_learning.peer_post.update'),
  ('peer_learning.peer_post', 'delete', 'peer_learning.peer_post.delete'),
  ('peer_learning.peer_post', 'export', 'peer_learning.peer_post.export'),
  ('peer_learning.peer_post', 'import', 'peer_learning.peer_post.import'),

  ('peer_learning.peer_answer', 'view', 'peer_learning.peer_answer.view'),
  ('peer_learning.peer_answer', 'create', 'peer_learning.peer_answer.create'),
  ('peer_learning.peer_answer', 'update', 'peer_learning.peer_answer.update'),
  ('peer_learning.peer_answer', 'delete', 'peer_learning.peer_answer.delete'),
  ('peer_learning.peer_answer', 'export', 'peer_learning.peer_answer.export'),
  ('peer_learning.peer_answer', 'import', 'peer_learning.peer_answer.import'),

  ('peer_learning.peer_session', 'view', 'peer_learning.peer_session.view'),
  ('peer_learning.peer_session', 'create', 'peer_learning.peer_session.create'),
  ('peer_learning.peer_session', 'update', 'peer_learning.peer_session.update'),
  ('peer_learning.peer_session', 'delete', 'peer_learning.peer_session.delete'),
  ('peer_learning.peer_session', 'export', 'peer_learning.peer_session.export'),
  ('peer_learning.peer_session', 'import', 'peer_learning.peer_session.import'),
  ('peer_learning.peer_session', 'approve', 'peer_learning.peer_session.approve'),

  ('peer_learning.peer_session_attendee', 'view', 'peer_learning.peer_session_attendee.view'),
  ('peer_learning.peer_session_attendee', 'create', 'peer_learning.peer_session_attendee.create'),
  ('peer_learning.peer_session_attendee', 'update', 'peer_learning.peer_session_attendee.update'),
  ('peer_learning.peer_session_attendee', 'delete', 'peer_learning.peer_session_attendee.delete'),
  ('peer_learning.peer_session_attendee', 'export', 'peer_learning.peer_session_attendee.export'),
  ('peer_learning.peer_session_attendee', 'import', 'peer_learning.peer_session_attendee.import'),

  ('peer_learning.settings', 'configure', 'peer_learning.settings.configure')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
