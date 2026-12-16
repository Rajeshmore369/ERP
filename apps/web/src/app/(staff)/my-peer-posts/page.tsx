'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader, Button, Badge, SideSheet, EmptyState } from '@campus-erp/ui';
import {
  QuestionDetailsDrawer,
  HelpAndSettingsPanel,
  formatPeerDate,
} from '../../(admin)/peer-learning/components/PeerLearningModalsAndPanels';

type StaffPeerTab = 'my_posts' | 'my_answers' | 'global_feed' | 'ask_question' | 'help';

export default function StaffMyPeerPostsPage() {
  const [tab, setTab] = useState<StaffPeerTab>('my_posts');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [workspace, setWorkspace] = useState<any>(null);
  const [globalPosts, setGlobalPosts] = useState<any[]>([]);
  const [activePostDetail, setActivePostDetail] = useState<any | null>(null);
  const [editingPost, setEditingPost] = useState<any | null>(null);
  const [editingAnswer, setEditingAnswer] = useState<any | null>(null);

  const [askForm, setAskForm] = useState({
    title: '',
    body: '',
    scope: 'local' as 'local' | 'global',
    course_id: '',
  });

  const loadWorkspace = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [wsRes, globRes] = await Promise.all([
        fetch('/api/v1/peer-learning/my/workspace', { credentials: 'include' }),
        fetch('/api/v1/peer-learning/posts?scope=global&limit=20', { credentials: 'include' }),
      ]);
      const wsJson = await wsRes.json().catch(() => ({}));
      if (!wsRes.ok) throw new Error(wsJson.detail || wsJson.message || 'Unable to load My Posts');
      setWorkspace(wsJson);

      if (globRes.ok) {
        const gJson = await globRes.json();
        setGlobalPosts(gJson.data || []);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load Staff Peer Learning workspace');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const openQuestionDetail = async (id: string) => {
    const res = await fetch(`/api/v1/peer-learning/posts/${id}`, { credentials: 'include' });
    if (res.ok) setActivePostDetail(await res.json());
  };

  return (
    <div className="space-y-6" data-testid="staff-my-peer-posts-page">
      <PageHeader
        title="My Posts — Peer learning (Faculty App)"
        purpose="View and edit your peer questions, review your posted answers, browse global discussions, and guide student learners."
        breadcrumbs={[
          { label: 'Staff Self-Service', href: '/employee-self-service' },
          { label: 'My Peer Posts' },
        ]}
        action={
          <Button type="button" variant="primary" size="md" onClick={() => setTab('ask_question')}>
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

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
          <div className="text-xs text-[#5D676E]">My questions</div>
          <div className="text-xl font-bold text-[#22272B]">
            {workspace?.my_summary?.my_posts_count ?? 0}
          </div>
        </div>
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
          <div className="text-xs text-[#5D676E]">My answers</div>
          <div className="text-xl font-bold text-[#1E3A5F]">
            {workspace?.my_summary?.my_answers_count ?? 0}
          </div>
        </div>
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
          <div className="text-xs text-[#5D676E]">Accepted solutions</div>
          <div className="text-xl font-bold text-[#1F7A4D]">
            {workspace?.my_summary?.my_accepted_answers_count ?? 0}
          </div>
        </div>
        <div className="rounded-lg border border-[#D5DBD7] bg-white p-3.5">
          <div className="text-xs text-[#5D676E]">Global posts</div>
          <div className="text-xl font-bold text-[#22272B]">
            {workspace?.kpis?.global_posts ?? 0}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div role="tablist" className="flex flex-wrap gap-1 border-b border-[#D5DBD7]">
        {(
          [
            { id: 'my_posts', label: 'My Posts' },
            { id: 'my_answers', label: 'My Answers' },
            { id: 'global_feed', label: 'Global Posts' },
            { id: 'ask_question', label: 'Post Question' },
            { id: 'help', label: 'Faculty Help' },
          ] as { id: StaffPeerTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-sm font-semibold border-b-2 ${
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
          Loading your peer questions and answers...
        </div>
      ) : (
        <>
          {tab === 'my_posts' && (
            <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-3">
              <h2 className="text-base font-bold text-[#22272B]">
                View & edit my posts ({(workspace?.my_posts || []).length})
              </h2>
              {(workspace?.my_posts || []).length === 0 ? (
                <EmptyState
                  title="You have not posted any questions yet"
                  description="Post a local course discussion prompt or global academic question."
                  actionLabel="Post question"
                  onAction={() => setTab('ask_question')}
                />
              ) : (
                <div className="space-y-3">
                  {(workspace?.my_posts || []).map((p: any) => (
                    <div
                      key={p.id}
                      className="rounded-lg border border-[#D5DBD7] p-4 flex flex-wrap items-start justify-between gap-3"
                    >
                      <div className="space-y-1 max-w-2xl">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant={p.scope === 'global' ? 'attention' : 'info'}>
                            {p.scope}
                          </Badge>
                          {p.course_code && <Badge variant="neutral">{p.course_code}</Badge>}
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
                        <p className="text-xs text-[#5D676E]">{p.body}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => openQuestionDetail(p.id)}
                        >
                          View details
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            setEditingPost({
                              id: p.id,
                              title: p.title,
                              body: p.body,
                              scope: p.scope,
                            })
                          }
                        >
                          Edit post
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
                  title="You have not posted any answers yet"
                  description="Open a question from Global Posts to share an explanation."
                />
              ) : (
                <div className="space-y-3">
                  {(workspace?.my_answers || []).map((a: any) => (
                    <div
                      key={a.id}
                      className="rounded-lg border border-[#D5DBD7] p-4 flex flex-wrap items-start justify-between gap-3"
                    >
                      <div className="space-y-1 max-w-2xl">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="font-semibold text-[#1E3A5F]">
                            Re: {a.post_title}
                          </span>
                          {a.is_accepted && <Badge variant="success">Accepted solution</Badge>}
                          <Badge variant="neutral">{a.upvotes || 0} ▲</Badge>
                        </div>
                        <p className="text-sm text-[#22272B]">{a.body}</p>
                        <div className="text-[11px] text-[#5D676E]">
                          Answered on {formatPeerDate(a.created_at)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => openQuestionDetail(a.post_id)}
                        >
                          Open thread
                        </Button>
                        <Button
                          type="button"
                          variant="quiet"
                          size="sm"
                          onClick={() => setEditingAnswer({ id: a.id, body: a.body })}
                        >
                          Edit answer
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {tab === 'global_feed' && (
            <section className="rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-3">
              <h2 className="text-base font-bold text-[#22272B]">
                Global posts ({globalPosts.length})
              </h2>
              <div className="space-y-3">
                {globalPosts.map((gp: any) => (
                  <div
                    key={gp.id}
                    className="rounded-lg border border-[#D5DBD7] p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-sm text-[#22272B]">{gp.title}</div>
                      <div className="text-xs text-[#5D676E]">
                        Asked by {gp.author_name} ({gp.author_role}) • {gp.answers_count || 0}{' '}
                        answers
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => openQuestionDetail(gp.id)}
                    >
                      View & post answer
                    </Button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {tab === 'ask_question' && (
            <section className="max-w-2xl rounded-lg border border-[#D5DBD7] bg-white p-5 space-y-4">
              <h2 className="text-base font-bold text-[#22272B]">Post question (Faculty App)</h2>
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
                    setNotice('Published peer question');
                    setAskForm({ title: '', body: '', scope: 'local', course_id: '' });
                    await loadWorkspace();
                    setTab('my_posts');
                  }
                }}
                className="space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Scope</label>
                    <select
                      value={askForm.scope}
                      onChange={(e) =>
                        setAskForm((p) => ({
                          ...p,
                          scope: e.target.value as 'local' | 'global',
                        }))
                      }
                      className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm bg-white"
                    >
                      <option value="local">Local</option>
                      <option value="global">Global</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Course</label>
                    <select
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
                  <label className="block text-xs font-semibold mb-1">Title *</label>
                  <input
                    type="text"
                    required
                    value={askForm.title}
                    onChange={(e) => setAskForm((p) => ({ ...p, title: e.target.value }))}
                    className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Question details *</label>
                  <textarea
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

          {tab === 'help' && (
            <HelpAndSettingsPanel
              helpData={workspace?.help}
              settings={workspace?.help?.settings}
              canConfigure={false}
            />
          )}
        </>
      )}

      {/* Question Details Drawer */}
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
          setNotice('Posted answer');
          await openQuestionDetail(postId);
          await loadWorkspace();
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
          setNotice('Marked answer as accepted solution');
          if (activePostDetail?.id) await openQuestionDetail(activePostDetail.id);
          await loadWorkspace();
        }}
      />

      {/* Edit My Post SideSheet */}
      <SideSheet
        isOpen={Boolean(editingPost)}
        onClose={() => setEditingPost(null)}
        title="Edit my peer question"
      >
        {editingPost && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch(`/api/v1/peer-learning/posts/${editingPost.id}`, {
                method: 'PUT',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  title: editingPost.title,
                  body: editingPost.body,
                  scope: editingPost.scope,
                }),
              });
              if (res.ok) {
                setNotice('Updated your peer question');
                setEditingPost(null);
                await loadWorkspace();
              }
            }}
            className="space-y-3"
          >
            <div>
              <label className="block text-xs font-semibold mb-1">Title *</label>
              <input
                type="text"
                required
                value={editingPost.title}
                onChange={(e) => setEditingPost((p: any) => ({ ...p, title: e.target.value }))}
                className="w-full rounded border border-[#D5DBD7] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Question details *</label>
              <textarea
                rows={4}
                required
                value={editingPost.body}
                onChange={(e) => setEditingPost((p: any) => ({ ...p, body: e.target.value }))}
                className="w-full rounded border border-[#D5DBD7] p-3 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setEditingPost(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save post
              </Button>
            </div>
          </form>
        )}
      </SideSheet>

      {/* Edit My Answer SideSheet */}
      <SideSheet
        isOpen={Boolean(editingAnswer)}
        onClose={() => setEditingAnswer(null)}
        title="Edit my answer"
      >
        {editingAnswer && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch(`/api/v1/peer-learning/answers/${editingAnswer.id}`, {
                method: 'PUT',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ body: editingAnswer.body }),
              });
              if (res.ok) {
                setNotice('Updated your answer');
                setEditingAnswer(null);
                await loadWorkspace();
              }
            }}
            className="space-y-3"
          >
            <textarea
              rows={4}
              required
              value={editingAnswer.body}
              onChange={(e) => setEditingAnswer((p: any) => ({ ...p, body: e.target.value }))}
              className="w-full rounded border border-[#D5DBD7] p-3 text-sm"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setEditingAnswer(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save answer
              </Button>
            </div>
          </form>
        )}
      </SideSheet>
    </div>
  );
}
