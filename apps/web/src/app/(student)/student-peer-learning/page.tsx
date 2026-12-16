'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, SideSheet, EmptyState } from '@campus-erp/ui';
import {
  QuestionDetailsDrawer,
  formatPeerDate,
} from '../../(admin)/peer-learning/components/PeerLearningModalsAndPanels';

type StudentPeerTab = 'feed' | 'ask' | 'my_posts' | 'my_answers' | 'help';

export default function StudentPeerLearningPage() {
  const [tab, setTab] = useState<StudentPeerTab>('feed');
  const [scopeFilter, setScopeFilter] = useState<'global' | 'local'>('global');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [workspace, setWorkspace] = useState<any>(null);
  const [feedPosts, setFeedPosts] = useState<any[]>([]);
  const [activePostDetail, setActivePostDetail] = useState<any | null>(null);
  const [editingPost, setEditingPost] = useState<any | null>(null);

  const [askForm, setAskForm] = useState({
    title: '',
    body: '',
    scope: 'global' as 'local' | 'global',
    course_id: '',
  });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [wsRes, feedRes] = await Promise.all([
        fetch('/api/v1/peer-learning/my/workspace', { credentials: 'include' }),
        fetch(`/api/v1/peer-learning/posts?scope=${scopeFilter}&limit=25`, {
          credentials: 'include',
        }),
      ]);
      const wsJson = await wsRes.json().catch(() => ({}));
      if (!wsRes.ok) throw new Error(wsJson.detail || wsJson.message || 'Could not load Peer learning');
      setWorkspace(wsJson);

      if (feedRes.ok) {
        const fJson = await feedRes.json();
        setFeedPosts(fJson.data || []);
      }
    } catch (err: any) {
      setError(err.message || 'Unable to load Peer Learning');
    } finally {
      setLoading(false);
    }
  }, [scopeFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openQuestionDetail = async (id: string) => {
    const res = await fetch(`/api/v1/peer-learning/posts/${id}`, { credentials: 'include' });
    if (res.ok) setActivePostDetail(await res.json());
  };

  const studentHelp = workspace?.help?.student_app_help;

  return (
    <div className="space-y-6" data-testid="student-peer-learning-page">
      <PageHeader
        title="Peer learning (Student App)"
        purpose="Ask local course doubts or global academic questions, answer classmates, and manage your posts and answers."
        action={
          <Button type="button" variant="primary" size="sm" onClick={() => setTab('ask')}>
            Post question
          </Button>
        }
      />

      {error && (
        <div role="alert" className="rounded-lg border border-[#F7BCB6] bg-[#FCE9E7] p-3 text-sm text-[#B42318]">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-lg border border-[#B7DFC9] bg-[#E5F3EB] p-3 text-sm text-[#1F7A4D]">
          {notice}
        </div>
      )}

      {/* Mobile-friendly Tabs */}
      <div role="tablist" className="flex flex-wrap gap-1 border-b border-[#D5DBD7]">
        {(
          [
            { id: 'feed', label: 'Global & Local Posts' },
            { id: 'ask', label: 'Post Question' },
            { id: 'my_posts', label: 'My Posts' },
            { id: 'my_answers', label: 'My Answers' },
            { id: 'help', label: 'Help' },
          ] as { id: StudentPeerTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`px-3 py-2 text-xs sm:text-sm font-semibold border-b-2 ${
              tab === t.id
                ? 'border-[#E3A21A] text-[#1E3A5F] bg-white rounded-t'
                : 'border-transparent text-[#5D676E]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-8 text-center text-sm text-[#5D676E]">
          Loading peer questions...
        </div>
      ) : (
        <>
          {tab === 'feed' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded border border-[#D5DBD7] bg-white p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => setScopeFilter('global')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded ${
                      scopeFilter === 'global' ? 'bg-[#1E3A5F] text-white' : 'text-[#22272B]'
                    }`}
                  >
                    Global Posts
                  </button>
                  <button
                    type="button"
                    onClick={() => setScopeFilter('local')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded ${
                      scopeFilter === 'local' ? 'bg-[#1E3A5F] text-white' : 'text-[#22272B]'
                    }`}
                  >
                    Local Course Posts
                  </button>
                </div>
                <span className="text-xs text-[#5D676E]">{feedPosts.length} questions</span>
              </div>

              {feedPosts.length === 0 ? (
                <EmptyState
                  title={`No ${scopeFilter} questions yet`}
                  description="Start the discussion by posting a question."
                  actionLabel="Post question"
                  onAction={() => setTab('ask')}
                />
              ) : (
                <div className="space-y-3">
                  {feedPosts.map((p: any) => (
                    <article
                      key={p.id}
                      className="rounded-lg border border-[#D5DBD7] bg-white p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant={p.scope === 'global' ? 'attention' : 'info'}>
                            {p.scope}
                          </Badge>
                          {p.course_code && <Badge variant="neutral">{p.course_code}</Badge>}
                        </div>
                        <Badge variant={p.has_accepted_answer ? 'success' : 'neutral'}>
                          {p.answers_count || 0} answers
                        </Badge>
                      </div>
                      <button
                        type="button"
                        onClick={() => openQuestionDetail(p.id)}
                        className="text-sm font-bold text-[#1E3A5F] hover:underline text-left"
                      >
                        {p.title}
                      </button>
                      <p className="text-xs text-[#5D676E] line-clamp-2">{p.body}</p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[#5D676E]">
                        <span>
                          {p.author_name} ({p.author_role}) • {formatPeerDate(p.created_at)}
                        </span>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => openQuestionDetail(p.id)}
                        >
                          View details & answer
                        </Button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'ask' && (
            <section className="max-w-2xl rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-4">
              <h2 className="text-base font-bold text-[#22272B]">Post question (Student App)</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await fetch('/api/v1/peer-learning/posts', {
                    method: 'POST',
                    credentials: 'include',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      title: askForm.title,
                      body: askForm.body,
                      scope: askForm.scope,
                      course_id: askForm.course_id || null,
                    }),
                  });
                  if (res.ok) {
                    setNotice('Question posted to Peer Learning');
                    setAskForm({ title: '', body: '', scope: 'global', course_id: '' });
                    await loadData();
                    setTab('my_posts');
                  }
                }}
                className="space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1" htmlFor="stu-ask-scope">
                      Scope
                    </label>
                    <select
                      id="stu-ask-scope"
                      value={askForm.scope}
                      onChange={(e) =>
                        setAskForm((p) => ({
                          ...p,
                          scope: e.target.value as 'local' | 'global',
                        }))
                      }
                      className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm bg-white"
                    >
                      <option value="global">Global</option>
                      <option value="local">Local (college)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1" htmlFor="stu-ask-course">
                      Course (optional)
                    </label>
                    <select
                      id="stu-ask-course"
                      value={askForm.course_id}
                      onChange={(e) => setAskForm((p) => ({ ...p, course_id: e.target.value }))}
                      className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm bg-white"
                    >
                      <option value="">General</option>
                      {(workspace?.lookups?.courses || []).map((c: any) => (
                        <option key={c.id} value={c.id}>
                          {c.code} — {c.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" htmlFor="stu-ask-title">
                    Question title *
                  </label>
                  <input
                    id="stu-ask-title"
                    type="text"
                    required
                    value={askForm.title}
                    onChange={(e) => setAskForm((p) => ({ ...p, title: e.target.value }))}
                    className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" htmlFor="stu-ask-body">
                    Details *
                  </label>
                  <textarea
                    id="stu-ask-body"
                    rows={4}
                    required
                    value={askForm.body}
                    onChange={(e) => setAskForm((p) => ({ ...p, body: e.target.value }))}
                    className="w-full rounded border border-[#D5DBD7] p-3 text-sm"
                  />
                </div>
                <Button type="submit" variant="primary">
                  Publish question
                </Button>
              </form>
            </section>
          )}

          {tab === 'my_posts' && (
            <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-3">
              <h2 className="text-base font-bold text-[#22272B]">
                View & edit my posts ({(workspace?.my_posts || []).length})
              </h2>
              {(workspace?.my_posts || []).length === 0 ? (
                <EmptyState
                  title="No questions posted yet"
                  description="Ask a question to get answers from peers and faculty."
                />
              ) : (
                <div className="space-y-3">
                  {(workspace?.my_posts || []).map((mp: any) => (
                    <div
                      key={mp.id}
                      className="rounded border border-[#D5DBD7] p-3.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-sm text-[#22272B]">{mp.title}</div>
                        <div className="text-xs text-[#5D676E]">
                          {mp.scope} • {mp.answers_count || 0} answers
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => openQuestionDetail(mp.id)}
                        >
                          View
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            setEditingPost({ id: mp.id, title: mp.title, body: mp.body })
                          }
                        >
                          Edit
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {tab === 'my_answers' && (
            <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-3">
              <h2 className="text-base font-bold text-[#22272B]">
                View my answers ({(workspace?.my_answers || []).length})
              </h2>
              {(workspace?.my_answers || []).length === 0 ? (
                <EmptyState
                  title="No answers posted yet"
                  description="Help a classmate by answering an open question."
                />
              ) : (
                <div className="space-y-3">
                  {(workspace?.my_answers || []).map((ma: any) => (
                    <div key={ma.id} className="rounded border border-[#D5DBD7] p-3.5 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="font-semibold text-[#1E3A5F]">Re: {ma.post_title}</span>
                        {ma.is_accepted && <Badge variant="success">Accepted</Badge>}
                        <Badge variant="neutral">{ma.upvotes || 0} ▲</Badge>
                      </div>
                      <p className="text-sm text-[#22272B]">{ma.body}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {tab === 'help' && (
            <section
              className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-4"
              data-testid="student-peer-help-section"
            >
              <div>
                <h2 className="text-base font-bold text-[#22272B]">
                  {studentHelp?.headline || 'Peer Learning Guide — Student App'}
                </h2>
                <p className="text-xs text-[#5D676E] mt-0.5">{studentHelp?.summary}</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(studentHelp?.sections || []).map((s: any, idx: number) => (
                  <div key={idx} className="rounded border border-[#D5DBD7] bg-[#F4F6F3]/60 p-3">
                    <div className="text-sm font-bold text-[#22272B]">{s.title}</div>
                    <p className="text-xs text-[#5D676E] mt-1">{s.body}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      <QuestionDetailsDrawer
        post={activePostDetail}
        onClose={() => setActivePostDetail(null)}
        onPostAnswer={async (postId, body) => {
          await fetch(`/api/v1/peer-learning/posts/${postId}/answers`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ body }),
          });
          setNotice('Posted your answer');
          await openQuestionDetail(postId);
          await loadData();
        }}
        onUpvoteAnswer={async (answerId) => {
          await fetch(`/api/v1/peer-learning/answers/${answerId}/upvote`, {
            method: 'POST',
            credentials: 'include',
          });
          if (activePostDetail?.id) await openQuestionDetail(activePostDetail.id);
        }}
        onAcceptAnswer={async (answerId) => {
          await fetch(`/api/v1/peer-learning/answers/${answerId}/accept`, {
            method: 'POST',
            credentials: 'include',
          });
          if (activePostDetail?.id) await openQuestionDetail(activePostDetail.id);
          await loadData();
        }}
      />

      <SideSheet
        isOpen={Boolean(editingPost)}
        onClose={() => setEditingPost(null)}
        title="Edit my question"
      >
        {editingPost && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch(`/api/v1/peer-learning/posts/${editingPost.id}`, {
                method: 'PUT',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title: editingPost.title, body: editingPost.body }),
              });
              if (res.ok) {
                setNotice('Saved changes to your question');
                setEditingPost(null);
                await loadData();
              }
            }}
            className="space-y-3"
          >
            <input
              type="text"
              required
              value={editingPost.title}
              onChange={(e) => setEditingPost((p: any) => ({ ...p, title: e.target.value }))}
              className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
            />
            <textarea
              rows={4}
              required
              value={editingPost.body}
              onChange={(e) => setEditingPost((p: any) => ({ ...p, body: e.target.value }))}
              className="w-full rounded border border-[#D5DBD7] p-3 text-sm"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setEditingPost(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save
              </Button>
            </div>
          </form>
        )}
      </SideSheet>
    </div>
  );
}
