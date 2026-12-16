'use client';

import React, { useState } from 'react';
import { Badge, Button } from '@campus-erp/ui';

interface WidgetLiveRendererProps {
  feed: any;
  publicToken?: string;
  isPublicEmbed?: boolean;
  onFilterChange?: (params: Record<string, string>) => void;
}

export function WidgetLiveRenderer({
  feed,
  publicToken,
  isPublicEmbed = false,
  onFilterChange,
}: WidgetLiveRendererProps) {
  const widget = feed?.widget || {};
  const inst = feed?.institution || {};
  const data = feed?.data || {};
  const kind = String(widget.kind || 'news_events');
  const accentColor = widget.config?.theme_color || '#1E3A5F';

  const [searchQuery, setSearchQuery] = useState('');
  const [mediumFilter, setMediumFilter] = useState('all');

  // Grievance / Caste-Based Discrimination submission & tracking state
  const [grievanceTab, setGrievanceTab] = useState<'submit' | 'track'>('submit');
  const [grvStakeholder, setGrvStakeholder] = useState('student');
  const [grvAnonymous, setGrvAnonymous] = useState(false);
  const [grvName, setGrvName] = useState('');
  const [grvEmail, setGrvEmail] = useState('');
  const [grvCategory, setGrvCategory] = useState('');
  const [grvCommitteeId, setGrvCommitteeId] = useState('');
  const [grvSubject, setGrvSubject] = useState('');
  const [grvDescription, setGrvDescription] = useState('');
  const [grvReceipt, setGrvReceipt] = useState<any>(null);
  const [grvError, setGrvError] = useState<string | null>(null);

  const [trackTicketNo, setTrackTicketNo] = useState('');
  const [trackedTicket, setTrackedTicket] = useState<any>(null);

  const triggerFilter = (qVal: string, medVal = mediumFilter) => {
    if (!onFilterChange) return;
    const next: Record<string, string> = {};
    if (qVal.trim()) next.q = qVal.trim();
    if (medVal !== 'all') next.medium = medVal;
    onFilterChange(next);
  };

  const handleGrievanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!publicToken) return;
    setGrvError(null);
    setGrvReceipt(null);
    try {
      const res = await fetch(
        `/api/v1/website-integration/public/widgets/${encodeURIComponent(publicToken)}/grievances`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            stakeholder: grvStakeholder,
            is_anonymous: grvAnonymous,
            complainant_name: grvAnonymous ? undefined : grvName,
            email: grvAnonymous ? undefined : grvEmail,
            category: grvCategory || undefined,
            committee_id: grvCommitteeId || undefined,
            subject: grvSubject,
            description: grvDescription,
          }),
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.message || 'Could not submit grievance');
      setGrvReceipt(body);
      setGrvSubject('');
      setGrvDescription('');
    } catch (err: any) {
      setGrvError(err.message || 'Submission failed');
    }
  };

  const handleTrackGrievance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!publicToken || !trackTicketNo.trim()) return;
    setGrvError(null);
    setTrackedTicket(null);
    try {
      const res = await fetch(
        `/api/v1/website-integration/public/widgets/${encodeURIComponent(
          publicToken
        )}/grievances/${encodeURIComponent(trackTicketNo.trim())}`
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.message || 'Ticket not found');
      setTrackedTicket(body);
    } catch (err: any) {
      setGrvError(err.message || 'Lookup failed');
    }
  };

  return (
    <div
      className="bg-white border border-[#D5DBD7] rounded-lg overflow-hidden shadow-sm text-[#22272B]"
      data-testid={`widget-renderer-${kind}`}
    >
      {/* Branded Widget Header */}
      <div
        className="px-4 py-3.5 text-white flex flex-wrap items-center justify-between gap-2"
        style={{ backgroundColor: accentColor }}
      >
        <div>
          <div className="text-[11px] uppercase tracking-wider opacity-85">
            {inst.name || 'Campus ERP Institution'} {inst.institute_code ? `• ${inst.institute_code}` : ''}
          </div>
          <h3 className="text-base font-semibold leading-snug">{widget.title || 'Institute Website Portal'}</h3>
        </div>
        <span className="text-[11px] bg-white/15 px-2.5 py-0.5 rounded font-medium">
          Published Public Feed
        </span>
      </div>

      <div className="p-4 space-y-4">
        {/* 1. GRIEVANCE REDRESSAL & CASTE-BASED DISCRIMINATION PORTALS */}
        {(kind === 'grievance_portal' || kind === 'caste_discrimination_portal') && (
          <div className="space-y-4">
            <div className="bg-[#F4F6F3] border border-[#D5DBD7] rounded p-3 text-xs flex flex-wrap items-center justify-between gap-2">
              <span>{data.helpline_notice}</span>
              <Badge variant="success">
                Resolved Cases: {data.public_statistics?.resolved_grievances_count ?? 0}
              </Badge>
            </div>

            {(data.public_redressal_committees || []).length > 0 && (
              <div className="text-xs">
                <span className="font-semibold text-[#5D676E]">Statutory Redressal Committees: </span>
                {(data.public_redressal_committees || []).map((c: any) => c.name).join(' • ')}
              </div>
            )}

            <div className="flex gap-2 border-b border-[#D5DBD7] pb-2">
              <button
                type="button"
                onClick={() => setGrievanceTab('submit')}
                className={`px-3 py-1 rounded text-xs font-medium ${
                  grievanceTab === 'submit' ? 'bg-[#1E3A5F] text-white' : 'bg-[#F4F6F3] text-[#22272B]'
                }`}
              >
                {kind === 'caste_discrimination_portal'
                  ? 'Register Discrimination Complaint'
                  : 'Submit Grievance'}
              </button>
              <button
                type="button"
                onClick={() => setGrievanceTab('track')}
                className={`px-3 py-1 rounded text-xs font-medium ${
                  grievanceTab === 'track' ? 'bg-[#1E3A5F] text-white' : 'bg-[#F4F6F3] text-[#22272B]'
                }`}
              >
                Track Ticket Status
              </button>
            </div>

            {grvError && (
              <div role="alert" className="bg-[#FCE9E7] border border-[#B42318] text-[#B42318] p-2.5 rounded text-xs">
                {grvError}
              </div>
            )}

            {grvReceipt && (
              <div className="bg-[#E5F3EB] border border-[#1F7A4D] text-[#1F7A4D] p-3 rounded text-xs">
                <strong>Complaint Registered:</strong> Ticket <code>{grvReceipt.ticket_no}</code> ({grvReceipt.status})
                recorded on {grvReceipt.submitted_at_ist}. Save this ticket number to track status.
              </div>
            )}

            {grievanceTab === 'submit' ? (
              <form onSubmit={handleGrievanceSubmit} className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <select
                    aria-label="Stakeholder role"
                    value={grvStakeholder}
                    onChange={(e) => setGrvStakeholder(e.target.value)}
                    className="border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white"
                  >
                    <option value="student">Student</option>
                    <option value="parent">Parent / Guardian</option>
                    <option value="faculty">Faculty</option>
                    <option value="staff">Non-Teaching Staff</option>
                    <option value="alumni">Alumni</option>
                  </select>
                  <select
                    aria-label="Grievance category"
                    value={grvCategory}
                    onChange={(e) => setGrvCategory(e.target.value)}
                    className="border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white"
                  >
                    <option value="">Select Category...</option>
                    {(data.categories || []).map((cat: any, idx: number) => (
                      <option key={cat.code || idx} value={cat.label}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Redressal committee"
                    value={grvCommitteeId}
                    onChange={(e) => setGrvCommitteeId(e.target.value)}
                    className="border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white"
                  >
                    <option value="">Auto-Route to Statutory Cell</option>
                    {(data.public_redressal_committees || []).map((c: any) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                {data.allow_anonymous && (
                  <label className="inline-flex items-center gap-2 text-xs text-[#22272B]">
                    <input
                      type="checkbox"
                      checked={grvAnonymous}
                      onChange={(e) => setGrvAnonymous(e.target.checked)}
                    />
                    Submit confidentially / anonymously
                  </label>
                )}

                {!grvAnonymous && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      placeholder="Full Name"
                      value={grvName}
                      onChange={(e) => setGrvName(e.target.value)}
                      className="border border-[#D5DBD7] rounded px-2.5 py-1.5"
                    />
                    <input
                      type="email"
                      placeholder="Email Address"
                      value={grvEmail}
                      onChange={(e) => setGrvEmail(e.target.value)}
                      className="border border-[#D5DBD7] rounded px-2.5 py-1.5"
                    />
                  </div>
                )}

                <input
                  type="text"
                  required
                  placeholder="Complaint Subject *"
                  value={grvSubject}
                  onChange={(e) => setGrvSubject(e.target.value)}
                  className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5"
                />
                <textarea
                  required
                  rows={3}
                  placeholder="Detailed description of grievance / incident *"
                  value={grvDescription}
                  onChange={(e) => setGrvDescription(e.target.value)}
                  className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5"
                />
                <Button type="submit" variant="primary" disabled={!isPublicEmbed && !publicToken}>
                  {widget.config?.cta_label || 'Submit Official Complaint'}
                </Button>
              </form>
            ) : (
              <form onSubmit={handleTrackGrievance} className="space-y-3 text-xs">
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    placeholder="Enter Ticket No (e.g. GRV-1-889900-AB12)"
                    value={trackTicketNo}
                    onChange={(e) => setTrackTicketNo(e.target.value)}
                    className="flex-1 border border-[#D5DBD7] rounded px-2.5 py-1.5"
                  />
                  <Button type="submit" variant="secondary">
                    Check Ticket Status
                  </Button>
                </div>
                {trackedTicket && (
                  <div className="bg-[#F4F6F3] border border-[#D5DBD7] rounded p-3 space-y-1">
                    <div>
                      <strong>Ticket:</strong> {trackedTicket.ticket_no} •{' '}
                      <Badge variant="info">{trackedTicket.status}</Badge>
                    </div>
                    <div className="text-[#5D676E]">
                      Category: {trackedTicket.category} • Filed: {trackedTicket.created_at_ist} • Official Updates:{' '}
                      {trackedTicket.updates_count}
                    </div>
                  </div>
                )}
              </form>
            )}
          </div>
        )}

        {/* 2. INSTITUTE LMS LOGIN */}
        {kind === 'lms_login' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (typeof window !== 'undefined') {
                  window.location.href = data.login_portal?.login_url || '/login';
                }
              }}
              className="bg-[#F4F6F3] border border-[#D5DBD7] rounded-lg p-4 space-y-3 text-xs"
            >
              <div className="font-semibold text-sm text-[#22272B]">Student & Faculty LMS Sign-In</div>
              <input
                type="text"
                placeholder="Campus ERP Username or Institutional Email"
                className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white"
              />
              <input
                type="password"
                placeholder="Password"
                className="w-full border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white"
              />
              <Button type="submit" variant="primary">
                {data.login_portal?.cta_label || 'Sign in to LMS'}
              </Button>
            </form>
            <div className="space-y-2 text-xs">
              <div className="font-semibold text-[#22272B]">Published Open Digital Courses</div>
              {(data.featured_published_courses || []).length === 0 ? (
                <p className="text-[#5D676E]">Sign in with your institutional credentials to view enrolled courses.</p>
              ) : (
                (data.featured_published_courses || []).map((c: any) => (
                  <div key={c.id} className="border border-[#D5DBD7] rounded p-2.5">
                    <div className="font-semibold text-[#1E3A5F]">{c.title}</div>
                    {c.description && <div className="text-[#5D676E] mt-0.5">{c.description}</div>}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* 3. LATEST NEWS & EVENTS */}
        {(kind === 'news_events' || kind === 'notices') && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-2">
              <div className="font-semibold text-sm text-[#22272B]">Published Campus Notices</div>
              {(data.notices || []).length === 0 ? (
                <div className="p-4 bg-[#F4F6F3] rounded text-[#5D676E]">No public notices published currently.</div>
              ) : (
                (data.notices || []).map((n: any) => (
                  <div key={n.id} className="border border-[#D5DBD7] rounded p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="info">{n.category}</Badge>
                      <span className="text-[#5D676E]">{n.published_on_ist}</span>
                    </div>
                    <div className="font-semibold text-[#22272B]">{n.title}</div>
                    {n.body && <p className="text-[#5D676E] line-clamp-2">{n.body}</p>}
                  </div>
                ))
              )}
            </div>

            {kind === 'news_events' && (
              <div className="space-y-2">
                <div className="font-semibold text-sm text-[#22272B]">Approved Institute Events</div>
                {(data.events || []).length === 0 ? (
                  <div className="p-4 bg-[#F4F6F3] rounded text-[#5D676E]">No upcoming public events scheduled.</div>
                ) : (
                  (data.events || []).map((ev: any) => (
                    <div key={ev.id} className="border border-[#D5DBD7] rounded p-3 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="attention">{ev.category || 'Campus Event'}</Badge>
                        <span className="text-[#5D676E]">{ev.starts_at_ist}</span>
                      </div>
                      <div className="font-semibold text-[#1E3A5F]">{ev.title}</div>
                      <div className="text-[#5D676E]">
                        {ev.venue ? `Venue: ${ev.venue}` : ''} {ev.department_name ? `• ${ev.department_name}` : ''}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        {/* 4. ALUMNI PORTAL */}
        {kind === 'alumni_portal' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-2">
              <div className="font-semibold text-sm text-[#22272B]">Alumni Mentors Directory</div>
              {(data.mentors || []).length === 0 ? (
                <div className="p-4 bg-[#F4F6F3] rounded text-[#5D676E]">No public alumni mentors listed yet.</div>
              ) : (
                (data.mentors || []).map((m: any) => (
                  <div key={m.id} className="border border-[#D5DBD7] rounded p-3 flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-[#22272B]">{m.alumni_name}</div>
                      <div className="text-[#5D676E]">
                        {m.designation || 'Alumni Mentor'} {m.current_org ? `at ${m.current_org}` : ''}
                      </div>
                    </div>
                    {m.city && <Badge variant="neutral">{m.city}</Badge>}
                  </div>
                ))
              )}
            </div>
            <div className="space-y-2">
              <div className="font-semibold text-sm text-[#22272B]">Alumni Meets & Reunions</div>
              {(data.alumni_events || []).length === 0 ? (
                <div className="p-4 bg-[#F4F6F3] rounded text-[#5D676E]">No upcoming alumni meets announced.</div>
              ) : (
                (data.alumni_events || []).map((ev: any) => (
                  <div key={ev.id} className="border border-[#D5DBD7] rounded p-3">
                    <div className="font-semibold text-[#1E3A5F]">{ev.title}</div>
                    <div className="text-[#5D676E]">
                      {ev.starts_at_ist} {ev.venue ? `• ${ev.venue}` : ''}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* 5. TEACHING LEARNING FEEDBACK & ANALYSIS */}
        {kind === 'feedback_analysis' && (
          <div className="space-y-3 text-xs">
            {(data.surveys || []).length === 0 ? (
              <div className="p-4 bg-[#F4F6F3] rounded text-[#5D676E]">
                No feedback surveys have been published for public website display yet.
              </div>
            ) : (
              (data.surveys || []).map((s: any) => (
                <div key={s.id} className="border border-[#D5DBD7] rounded p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-sm text-[#22272B]">{s.title}</div>
                      <div className="text-[#5D676E]">
                        {s.feedback_type_name} • Stakeholder: {s.stakeholder} • Responses: {s.responses_count}
                      </div>
                    </div>
                    {s.average_rating && <Badge variant="success">Avg Score: {s.average_rating}</Badge>}
                  </div>
                  {(s.actions_taken || []).length > 0 && (
                    <div className="bg-[#F4F6F3] rounded p-2.5">
                      <div className="font-semibold text-[#22272B] mb-1">IQAC Action Taken Report:</div>
                      <ul className="list-disc pl-4 space-y-0.5 text-[#5D676E]">
                        {s.actions_taken.map((a: any, idx: number) => (
                          <li key={idx}>
                            {a.action_taken} {a.done_on_ist ? `(${a.done_on_ist})` : ''}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* 6. INSTITUTE ONLINE COURSES */}
        {kind === 'online_courses' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {(data.courses || []).length === 0 ? (
              <div className="col-span-2 p-4 bg-[#F4F6F3] rounded text-[#5D676E]">
                No public online courses published yet.
              </div>
            ) : (
              (data.courses || []).map((c: any) => (
                <div key={c.id} className="border border-[#D5DBD7] rounded p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={c.self_enrol ? 'success' : 'info'}>
                      {c.self_enrol ? 'Open Self-Enrol' : 'Public Course'}
                    </Badge>
                    {c.avg_rating && <span className="font-semibold text-[#E3A21A]">★ {c.avg_rating} / 5</span>}
                  </div>
                  <div className="font-semibold text-sm text-[#1E3A5F]">{c.title}</div>
                  {c.description && <p className="text-[#5D676E]">{c.description}</p>}
                  <div className="text-[#5D676E] pt-1 border-t border-[#D5DBD7]">
                    Instructor: {c.instructor_name} • Modules: {c.modules_count} • Lessons: {c.approved_lessons_count}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* 7. LATEST FACULTY PROFILE */}
        {kind === 'faculty_profile' && (
          <div className="space-y-3 text-xs">
            {onFilterChange && (
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Search faculty by name, designation or department..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="flex-1 border border-[#D5DBD7] rounded px-2.5 py-1.5"
                />
                <Button variant="secondary" onClick={() => triggerFilter(searchQuery)}>
                  Search Faculty
                </Button>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(data.faculty || []).length === 0 ? (
                <div className="col-span-2 p-4 bg-[#F4F6F3] rounded text-[#5D676E]">
                  No active teaching faculty profiles matched.
                </div>
              ) : (
                (data.faculty || []).map((f: any) => (
                  <div key={f.id} className="border border-[#D5DBD7] rounded p-3 space-y-1.5">
                    <div className="font-semibold text-sm text-[#22272B]">{f.display_name}</div>
                    <div className="text-[#1E3A5F] font-medium">
                      {f.designation} {f.department_name ? `• ${f.department_name}` : ''}
                    </div>
                    {(f.approved_achievements || []).length > 0 && (
                      <div className="pt-1 border-t border-[#D5DBD7] text-[#5D676E]">
                        <span className="font-semibold text-[#22272B]">Approved Research & Honours: </span>
                        {f.approved_achievements.map((a: any) => `${a.title}${a.year ? ` (${a.year})` : ''}`).join('; ')}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* 8. COMMITTEE & MEETINGS MANAGEMENT */}
        {kind === 'committee_meetings' && (
          <div className="space-y-3 text-xs">
            {(data.committees || []).length === 0 ? (
              <div className="p-4 bg-[#F4F6F3] rounded text-[#5D676E]">
                No public committees published for website display.
              </div>
            ) : (
              (data.committees || []).map((c: any) => (
                <div key={c.id} className="border border-[#D5DBD7] rounded p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-sm text-[#22272B]">{c.name}</div>
                    <Badge variant="info">{c.department_name}</Badge>
                  </div>
                  {c.purpose && <p className="text-[#5D676E]">{c.purpose}</p>}
                  {(c.members || []).length > 0 && (
                    <div className="text-[#5D676E]">
                      <strong className="text-[#22272B]">Committee Members: </strong>
                      {c.members.map((m: any) => `${m.member_name} (${m.role})`).join(', ')}
                    </div>
                  )}
                  {(c.meetings || []).length > 0 && (
                    <div className="bg-[#F4F6F3] rounded p-2.5 space-y-1">
                      <div className="font-semibold text-[#22272B]">Published Meetings & Minutes</div>
                      {c.meetings.map((mt: any) => (
                        <div key={mt.id} className="text-[#5D676E]">
                          • <strong>{mt.title}</strong> ({mt.scheduled_at_ist}, {mt.status})
                          {mt.published_minutes ? ` — Minutes: ${mt.published_minutes}` : ''}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* 9. LIBRARY OPAC */}
        {kind === 'library_opac' && (
          <div className="space-y-3 text-xs">
            {onFilterChange && (
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  placeholder="Search Library OPAC by Title, Author, ISBN or Subject..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="flex-1 border border-[#D5DBD7] rounded px-2.5 py-1.5"
                />
                <select
                  aria-label="Filter OPAC medium"
                  value={mediumFilter}
                  onChange={(e) => {
                    setMediumFilter(e.target.value);
                    triggerFilter(searchQuery, e.target.value);
                  }}
                  className="border border-[#D5DBD7] rounded px-2.5 py-1.5 bg-white"
                >
                  <option value="all">All Media</option>
                  <option value="book">Books</option>
                  <option value="journal">Journals</option>
                  <option value="ebook">E-Books</option>
                  <option value="thesis">Theses</option>
                </select>
                <Button variant="primary" onClick={() => triggerFilter(searchQuery, mediumFilter)}>
                  Search Catalog
                </Button>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border border-[#D5DBD7]">
                <thead className="bg-[#F4F6F3] text-[#5D676E]">
                  <tr>
                    <th className="p-2.5">Title & Authors</th>
                    <th className="p-2.5">ISBN / Publisher</th>
                    <th className="p-2.5">Medium</th>
                    <th className="p-2.5">Shelf</th>
                    <th className="p-2.5">Availability</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.catalog || []).length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-5 text-center text-[#5D676E]">
                        No bibliographic titles matched your OPAC search.
                      </td>
                    </tr>
                  ) : (
                    (data.catalog || []).map((b: any) => (
                      <tr key={b.id} className="border-t border-[#D5DBD7]">
                        <td className="p-2.5">
                          <div className="font-semibold text-[#22272B]">{b.title}</div>
                          <div className="text-[#5D676E]">{b.authors || '-'}</div>
                        </td>
                        <td className="p-2.5 text-[#5D676E]">
                          {b.isbn || '-'} {b.publisher ? `• ${b.publisher}` : ''}
                        </td>
                        <td className="p-2.5 uppercase">{b.medium || 'book'}</td>
                        <td className="p-2.5">{(b.shelves || []).join(', ') || 'Central Stack'}</td>
                        <td className="p-2.5">
                          <Badge variant={b.available_copies > 0 ? 'success' : 'attention'}>
                            {b.available_copies} / {b.total_copies} Available
                          </Badge>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 10. ONLINE ADMISSION / ENQUIRY / PLACEMENT OPENINGS FALLBACK */}
        {['online_admission', 'enquiry_form', 'crm_web_widget', 'placement_openings', 'results'].includes(kind) && (
          <div className="space-y-2 text-xs">
            {(data.active_programs || []).length > 0 && (
              <div>
                <div className="font-semibold text-[#22272B] mb-1">Programmes Open for Admission</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {data.active_programs.map((p: any) => (
                    <div key={p.id} className="border border-[#D5DBD7] rounded p-2.5">
                      <div className="font-semibold text-[#1E3A5F]">{p.name}</div>
                      <div className="text-[#5D676E]">
                        Code: {p.code} • Level: {String(p.level || '').toUpperCase()}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {(data.openings || []).map((o: any) => (
              <div key={o.id} className="border border-[#D5DBD7] rounded p-2.5">
                <div className="font-semibold text-[#1E3A5F]">
                  {o.title} — {o.company_name}
                </div>
                <div className="text-[#5D676E]">Apply by: {o.apply_by_ist || 'Open'}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
