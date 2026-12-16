'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { PageHeader, Button, Badge } from '@campus-erp/ui';

function evaluateVisibilityRule(rule: any, answers: Record<string, any>): boolean {
  if (!rule || !rule.depends_on) return true;
  const actual = answers[rule.depends_on];
  switch (rule.operator) {
    case 'equals':
      return String(actual ?? '') === String(rule.value ?? '');
    case 'not_equals':
      return String(actual ?? '') !== String(rule.value ?? '');
    case 'in':
      return Array.isArray(rule.value)
        ? rule.value.map((x: any) => String(x)).includes(String(actual ?? ''))
        : false;
    case 'not_empty':
      return actual !== undefined && actual !== null && String(actual).trim().length > 0;
    case 'greater_than': {
      const aNum = Number(actual);
      const tNum = Number(rule.value);
      return Number.isFinite(aNum) && Number.isFinite(tNum) && aNum > tNum;
    }
    default:
      return true;
  }
}

export default function LearnerFormsStudentPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [forms, setForms] = useState<any[]>([]);
  const [activeForm, setActiveForm] = useState<any | null>(null);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [submitting, setSubmitting] = useState(false);

  const loadForms = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/forms/learner/my-forms');
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.message || body.detail || 'Sign-in is required to access learner forms.');
      }
      const list = Array.isArray(body) ? body : [];
      setForms(list);
      if (list.length > 0 && !activeForm) {
        setActiveForm(list[0]);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [activeForm]);

  useEffect(() => {
    loadForms();
  }, [loadForms]);

  const setFieldValue = (key: string, value: any) => {
    setAnswers((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeForm) return;
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`/api/v1/forms/learner/${activeForm.id}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || body.detail || 'Submission failed');
      setSuccessMsg(body.confirmation_message || 'Learner form response submitted.');
      setAnswers({});
      await loadForms();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Learner Forms"
        purpose="Complete assigned academic surveys, course evaluations, and learner forms."
      />

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-lg border border-[#B42318] bg-[#FCE9E7] text-[#B42318] text-sm"
        >
          {error}
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="p-3.5 rounded-lg border border-[#1F7A4D] bg-[#E5F3EB] text-[#1F7A4D] text-sm"
        >
          {successMsg}
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-6 text-sm text-[#5D676E]">
          Loading assigned learner forms...
        </div>
      ) : forms.length === 0 ? (
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-8 text-center space-y-1">
          <p className="text-sm font-medium text-[#22272B]">No learner forms assigned right now</p>
          <p className="text-xs text-[#5D676E]">
            Assigned surveys and course feedback forms will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="space-y-2.5">
            {forms.map((f) => {
              const selected = activeForm?.id === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setActiveForm(f);
                    setAnswers({});
                    setSuccessMsg(null);
                  }}
                  className={`w-full text-left p-3.5 rounded-lg border transition-colors ${
                    selected
                      ? 'bg-[#23362F] text-[#E9EFEA] border-[#E3A21A]'
                      : 'bg-white text-[#22272B] border-[#D5DBD7] hover:bg-[#E6ECF3]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-sm font-semibold">{f.title}</span>
                    <Badge variant={f.my_response_id ? 'success' : 'attention'}>
                      {f.my_response_id ? f.my_response_status || 'submitted' : 'Pending'}
                    </Badge>
                  </div>
                  <p className={`text-xs ${selected ? 'text-[#9DB3A7]' : 'text-[#5D676E]'}`}>
                    {f.category_name || 'Learner Form'}
                    {f.due_on_ist ? ` · Due ${f.due_on_ist}` : ''}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-2">
            {activeForm && (
              <form
                onSubmit={handleSubmit}
                className="bg-white border border-[#D5DBD7] rounded-lg p-5 space-y-5"
              >
                <div className="border-b border-[#D5DBD7] pb-3">
                  <h2 className="text-lg font-semibold text-[#22272B]">{activeForm.title}</h2>
                  {activeForm.schema?.description && (
                    <p className="text-xs text-[#5D676E] mt-1">{activeForm.schema.description}</p>
                  )}
                </div>

                {(activeForm.schema?.sections || []).map((sec: any) => {
                  if (!evaluateVisibilityRule(sec.conditional_visibility, answers)) return null;
                  return (
                    <div
                      key={sec.id}
                      className="p-4 rounded-lg bg-[#F4F6F3] border border-[#D5DBD7] space-y-3.5"
                    >
                      <h3 className="text-sm font-semibold text-[#22272B]">{sec.title}</h3>
                      {(sec.fields || []).map((field: any) => {
                        if (field.is_active === false) return null;
                        if (!evaluateVisibilityRule(field.conditional_visibility, answers))
                          return null;
                        const val = answers[field.key] ?? '';

                        return (
                          <div key={field.key}>
                            <label
                              htmlFor={`learner-${field.key}`}
                              className="block text-xs font-medium text-[#22272B] mb-1"
                            >
                              {field.label}
                              {field.is_required && <span className="text-[#B42318] ml-1">*</span>}
                            </label>
                            {field.field_type === 'textarea' ? (
                              <textarea
                                id={`learner-${field.key}`}
                                rows={3}
                                required={Boolean(field.is_required)}
                                value={val}
                                onChange={(e) => setFieldValue(field.key, e.target.value)}
                                className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm bg-white"
                              />
                            ) : field.field_type === 'select' ? (
                              <select
                                id={`learner-${field.key}`}
                                required={Boolean(field.is_required)}
                                value={val}
                                onChange={(e) => setFieldValue(field.key, e.target.value)}
                                className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm bg-white"
                              >
                                <option value="">Select an option</option>
                                {(field.options || []).map((opt: string) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                ))}
                              </select>
                            ) : field.field_type === 'checkbox' ? (
                              <label className="inline-flex items-center gap-2 text-sm">
                                <input
                                  id={`learner-${field.key}`}
                                  type="checkbox"
                                  checked={Boolean(val)}
                                  onChange={(e) => setFieldValue(field.key, e.target.checked)}
                                />
                                Confirm
                              </label>
                            ) : (
                              <input
                                id={`learner-${field.key}`}
                                type={
                                  field.field_type === 'number' || field.field_type === 'decimal'
                                    ? 'number'
                                    : field.field_type === 'date'
                                    ? 'date'
                                    : field.field_type === 'email'
                                    ? 'email'
                                    : 'text'
                                }
                                step={field.field_type === 'decimal' ? '0.01' : undefined}
                                required={Boolean(field.is_required)}
                                value={val}
                                onChange={(e) => setFieldValue(field.key, e.target.value)}
                                className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm bg-white"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}

                <div className="flex justify-end">
                  <Button type="submit" variant="primary" disabled={submitting}>
                    {submitting ? 'Submitting...' : 'Submit learner form'}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
