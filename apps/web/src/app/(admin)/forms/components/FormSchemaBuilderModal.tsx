'use client';

import React, { useState, useEffect } from 'react';
import { Button, Badge } from '@campus-erp/ui';

const FIELD_TYPES = [
  'text',
  'textarea',
  'number',
  'decimal',
  'date',
  'datetime',
  'select',
  'multiselect',
  'checkbox',
  'radio',
  'email',
  'phone',
  'url',
  'file',
] as const;

const VISIBILITY_OPERATORS = ['equals', 'not_equals', 'in', 'not_empty', 'greater_than'] as const;

export interface BuilderFormModalProps {
  open: boolean;
  mode: 'public' | 'students';
  initialForm?: any | null;
  categories: any[];
  printTemplates: any[];
  onClose: () => void;
  onSaved: (saved: any) => void;
}

export function FormSchemaBuilderModal({
  open,
  mode,
  initialForm,
  categories,
  printTemplates,
  onClose,
  onSaved,
}: BuilderFormModalProps) {
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [status, setStatus] = useState<'draft' | 'open' | 'closed'>('open');
  const [publicSlug, setPublicSlug] = useState('');
  const [requireOtp, setRequireOtp] = useState(false);
  const [headerTemplateId, setHeaderTemplateId] = useState('');
  const [confirmationMessage, setConfirmationMessage] = useState(
    'Thank you! Your response has been recorded.'
  );
  const [schemaDescription, setSchemaDescription] = useState('');
  const [sections, setSections] = useState<any[]>([]);
  const [showRawJson, setShowRawJson] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErr(null);
    if (initialForm) {
      setTitle(initialForm.title || '');
      setCategoryId(initialForm.category_id ? String(initialForm.category_id) : '');
      setStatus(initialForm.status || 'open');
      setPublicSlug(initialForm.public_slug || '');
      setRequireOtp(Boolean(initialForm.require_otp));
      setHeaderTemplateId(initialForm.header_template_id ? String(initialForm.header_template_id) : '');
      setConfirmationMessage(
        initialForm.confirmation_message || 'Thank you! Your response has been recorded.'
      );
      setSchemaDescription(initialForm.schema?.description || '');
      const initSecs = Array.isArray(initialForm.schema?.sections)
        ? JSON.parse(JSON.stringify(initialForm.schema.sections))
        : [
            {
              id: 'sec_1',
              title: 'General Details',
              description: '',
              conditional_visibility: null,
              fields: [
                {
                  key: 'respondent_name',
                  label: 'Full Name',
                  field_type: 'text',
                  is_required: true,
                  is_active: true,
                },
              ],
            },
          ];
      setSections(initSecs);
    } else {
      setTitle('');
      const matchingCats = categories.filter((c) =>
        mode === 'public'
          ? c.audience === 'public' || c.audience === 'any'
          : c.audience === 'learner' || c.audience === 'any'
      );
      setCategoryId(matchingCats[0]?.id ? String(matchingCats[0].id) : '');
      setStatus('open');
      setPublicSlug('');
      setRequireOtp(false);
      setHeaderTemplateId(printTemplates[0]?.id ? String(printTemplates[0].id) : '');
      setConfirmationMessage('Thank you! Your response has been recorded.');
      setSchemaDescription('');
      setSections([
        {
          id: 'sec_1',
          title: mode === 'public' ? 'Respondent Information' : 'Academic Feedback Details',
          description: '',
          conditional_visibility: null,
          fields: [
            {
              key: mode === 'public' ? 'full_name' : 'overall_satisfaction',
              label: mode === 'public' ? 'Full Name' : 'Overall Satisfaction',
              field_type: mode === 'public' ? 'text' : 'select',
              options: mode === 'public' ? undefined : ['Excellent', 'Good', 'Needs Improvement'],
              is_required: true,
              is_active: true,
              validation: mode === 'public' ? { min_length: 2, max_length: 120 } : undefined,
              conditional_visibility: null,
            },
          ],
        },
      ]);
    }
  }, [open, initialForm, mode, categories, printTemplates]);

  if (!open) return null;

  const allFieldKeys: string[] = sections.flatMap((s) =>
    (s.fields || []).map((f: any) => String(f.key || '').trim()).filter(Boolean)
  );

  const addSection = () => {
    const nextIdx = sections.length + 1;
    setSections([
      ...sections,
      {
        id: `sec_${nextIdx}`,
        title: `Section ${nextIdx}`,
        description: '',
        conditional_visibility: null,
        fields: [
          {
            key: `field_${nextIdx}_1`,
            label: `Question ${nextIdx}.1`,
            field_type: 'text',
            is_required: false,
            is_active: true,
            conditional_visibility: null,
          },
        ],
      },
    ]);
  };

  const removeSection = (sIdx: number) => {
    if (sections.length <= 1) return;
    setSections(sections.filter((_, idx) => idx !== sIdx));
  };

  const updateSection = (sIdx: number, patch: Record<string, any>) => {
    setSections(sections.map((s, idx) => (idx === sIdx ? { ...s, ...patch } : s)));
  };

  const addField = (sIdx: number) => {
    const sec = sections[sIdx];
    const fIdx = (sec.fields?.length || 0) + 1;
    const nextFields = [
      ...(sec.fields || []),
      {
        key: `field_${sIdx + 1}_${fIdx}`,
        label: `Field ${fIdx}`,
        field_type: 'text',
        is_required: false,
        is_active: true,
        validation: {},
        conditional_visibility: null,
      },
    ];
    updateSection(sIdx, { fields: nextFields });
  };

  const removeField = (sIdx: number, fIdx: number) => {
    const sec = sections[sIdx];
    if ((sec.fields || []).length <= 1) return;
    updateSection(sIdx, {
      fields: sec.fields.filter((_: any, idx: number) => idx !== fIdx),
    });
  };

  const updateField = (sIdx: number, fIdx: number, patch: Record<string, any>) => {
    const sec = sections[sIdx];
    updateSection(sIdx, {
      fields: sec.fields.map((f: any, idx: number) => (idx === fIdx ? { ...f, ...patch } : f)),
    });
  };

  const buildPayloadSchema = () => ({
    version: 1,
    description: schemaDescription.trim() || null,
    sections: sections.map((sec, sIdx) => ({
      id: sec.id || `sec_${sIdx + 1}`,
      title: sec.title,
      description: sec.description || null,
      sort_order: sIdx + 1,
      conditional_visibility: sec.conditional_visibility?.depends_on
        ? sec.conditional_visibility
        : null,
      fields: (sec.fields || []).map((f: any) => {
        const cleanVal: Record<string, any> = {};
        if (f.validation?.min_length !== undefined && f.validation.min_length !== '')
          cleanVal.min_length = Number(f.validation.min_length);
        if (f.validation?.max_length !== undefined && f.validation.max_length !== '')
          cleanVal.max_length = Number(f.validation.max_length);
        if (f.validation?.min !== undefined && f.validation.min !== '')
          cleanVal.min = Number(f.validation.min);
        if (f.validation?.max !== undefined && f.validation.max !== '')
          cleanVal.max = Number(f.validation.max);
        if (f.validation?.pattern) cleanVal.pattern = String(f.validation.pattern);

        return {
          key: f.key,
          label: f.label,
          field_type: f.field_type,
          placeholder: f.placeholder || null,
          help_text: f.help_text || null,
          options: ['select', 'multiselect', 'radio'].includes(f.field_type)
            ? Array.isArray(f.options)
              ? f.options
              : String(f.options || 'Option 1, Option 2')
                  .split(',')
                  .map((o) => o.trim())
                  .filter(Boolean)
            : undefined,
          is_required: Boolean(f.is_required),
          is_active: f.is_active !== false,
          validation: Object.keys(cleanVal).length > 0 ? cleanVal : undefined,
          conditional_visibility: f.conditional_visibility?.depends_on
            ? f.conditional_visibility
            : null,
        };
      }),
    })),
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErr(null);
    try {
      const payload: Record<string, any> = {
        title: title.trim(),
        audience: mode,
        category_id: categoryId || undefined,
        status,
        confirmation_message: confirmationMessage.trim(),
        header_template_id: headerTemplateId || undefined,
        schema: buildPayloadSchema(),
      };
      if (mode === 'public') {
        if (publicSlug.trim()) payload.public_slug = publicSlug.trim();
        payload.require_otp = requireOtp;
      }

      const url = initialForm
        ? `/api/v1/forms/definitions/${initialForm.id}`
        : '/api/v1/forms/definitions';
      const method = initialForm ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.message || body.detail || 'Could not save form');
      }
      onSaved(body);
    } catch (error: any) {
      setErr(error.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        initialForm
          ? `Edit ${mode === 'public' ? 'public' : 'learner'} form`
          : `Create ${mode === 'public' ? 'public' : 'learner'} form`
      }
      className="fixed inset-0 z-50 bg-black/50 flex justify-end"
    >
      <div className="w-full max-w-4xl bg-white h-full overflow-y-auto shadow-xl flex flex-col">
        <div className="px-4 sm:px-6 py-4 border-b border-[#D5DBD7] bg-[#23362F] text-[#E9EFEA] flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">
              {initialForm ? 'Edit' : 'Create'} {mode === 'public' ? 'public form' : 'learner form'}
            </h2>
            <p className="text-xs text-[#9DB3A7]">
              {mode === 'public'
                ? 'Generates a public URL slug and printable QR code for external respondents.'
                : 'Requires learner sign-in and supports student or section assignments.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded text-xs bg-[#34503F] text-white hover:bg-[#34503F]/80 focus:outline-none focus:ring-2 focus:ring-[#E3A21A]"
          >
            Close
          </button>
        </div>

        <form onSubmit={handleSave} className="p-4 sm:p-6 space-y-6 flex-1">
          {err && (
            <div
              role="alert"
              className="p-3 rounded border border-[#B42318] bg-[#FCE9E7] text-[#B42318] text-sm"
            >
              {err}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#22272B] mb-1">Form title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Campus Infrastructure Feedback Survey"
                className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#22272B] mb-1">Category</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
              >
                <option value="">Uncategorised</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.audience})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#22272B] mb-1">Form status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as any)}
                className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
              >
                <option value="open">Open</option>
                <option value="draft">Draft</option>
                <option value="closed">Closed</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#22272B] mb-1">Print template</label>
              <select
                value={headerTemplateId}
                onChange={(e) => setHeaderTemplateId(e.target.value)}
                className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
              >
                <option value="">Default Forms Template</option>
                {printTemplates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            {mode === 'public' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-[#22272B] mb-1">
                    Public URL slug (auto-generated if blank)
                  </label>
                  <input
                    type="text"
                    value={publicSlug}
                    onChange={(e) => setPublicSlug(e.target.value)}
                    placeholder="e.g., alumni-feedback-2026"
                    className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
                  />
                </div>
                <div className="flex items-center pt-5">
                  <label className="inline-flex items-center gap-2 text-sm text-[#22272B] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={requireOtp}
                      onChange={(e) => setRequireOtp(e.target.checked)}
                      className="rounded border-[#D5DBD7]"
                    />
                    Require mobile OTP verification before submit
                  </label>
                </div>
              </>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#22272B] mb-1">
                Instructions / schema description
              </label>
              <input
                type="text"
                value={schemaDescription}
                onChange={(e) => setSchemaDescription(e.target.value)}
                placeholder="Shown above the first section"
                className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#22272B] mb-1">
                Confirmation message
              </label>
              <input
                type="text"
                value={confirmationMessage}
                onChange={(e) => setConfirmationMessage(e.target.value)}
                className="w-full border border-[#D5DBD7] rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
              />
            </div>
          </div>

          {/* JSON Schema Sections Designer */}
          <div className="border-t border-[#D5DBD7] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-sm font-semibold text-[#22272B]">
                  Form sections, field types, validation & conditional visibility
                </h3>
                <p className="text-xs text-[#5D676E]">
                  Configure structured sections, validation limits, and dynamic visibility rules.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowRawJson(!showRawJson)}
                >
                  {showRawJson ? 'Hide JSON preview' : 'Preview JSON schema'}
                </Button>
                <Button type="button" variant="secondary" onClick={addSection}>
                  Add section
                </Button>
              </div>
            </div>

            {showRawJson && (
              <pre className="p-3 mb-4 rounded bg-[#23362F] text-[#E9EFEA] text-xs overflow-x-auto max-h-60">
                {JSON.stringify(buildPayloadSchema(), null, 2)}
              </pre>
            )}

            <div className="space-y-4">
              {sections.map((sec, sIdx) => (
                <div
                  key={sec.id || sIdx}
                  className="border border-[#D5DBD7] rounded-lg bg-[#F4F6F3] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                      <Badge variant="info">Section {sIdx + 1}</Badge>
                      <input
                        type="text"
                        required
                        value={sec.title}
                        onChange={(e) => updateSection(sIdx, { title: e.target.value })}
                        placeholder="Section title"
                        className="flex-1 border border-[#D5DBD7] rounded px-2.5 py-1.5 text-sm bg-white"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <Button type="button" variant="secondary" onClick={() => addField(sIdx)}>
                        Add field
                      </Button>
                      {sections.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeSection(sIdx)}
                          className="text-xs text-[#B42318] hover:underline px-2 py-1"
                        >
                          Remove section
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Section conditional visibility */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-white p-2.5 rounded border border-[#D5DBD7]">
                    <div>
                      <label className="block text-[11px] text-[#5D676E]">
                        Section visible when field
                      </label>
                      <select
                        value={sec.conditional_visibility?.depends_on || ''}
                        onChange={(e) => {
                          const dep = e.target.value;
                          updateSection(sIdx, {
                            conditional_visibility: dep
                              ? {
                                  depends_on: dep,
                                  operator: sec.conditional_visibility?.operator || 'equals',
                                  value: sec.conditional_visibility?.value ?? '',
                                }
                              : null,
                          });
                        }}
                        className="w-full border border-[#D5DBD7] rounded px-2 py-1 text-xs bg-white"
                      >
                        <option value="">Always visible</option>
                        {allFieldKeys.map((k) => (
                          <option key={k} value={k}>
                            {k}
                          </option>
                        ))}
                      </select>
                    </div>
                    {sec.conditional_visibility?.depends_on && (
                      <>
                        <div>
                          <label className="block text-[11px] text-[#5D676E]">Operator</label>
                          <select
                            value={sec.conditional_visibility.operator || 'equals'}
                            onChange={(e) =>
                              updateSection(sIdx, {
                                conditional_visibility: {
                                  ...sec.conditional_visibility,
                                  operator: e.target.value,
                                },
                              })
                            }
                            className="w-full border border-[#D5DBD7] rounded px-2 py-1 text-xs bg-white"
                          >
                            {VISIBILITY_OPERATORS.map((op) => (
                              <option key={op} value={op}>
                                {op}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] text-[#5D676E]">Match value</label>
                          <input
                            type="text"
                            value={sec.conditional_visibility.value ?? ''}
                            onChange={(e) =>
                              updateSection(sIdx, {
                                conditional_visibility: {
                                  ...sec.conditional_visibility,
                                  value: e.target.value,
                                },
                              })
                            }
                            className="w-full border border-[#D5DBD7] rounded px-2 py-1 text-xs"
                          />
                        </div>
                      </>
                    )}
                  </div>

                  {/* Fields inside section */}
                  <div className="space-y-2.5">
                    {(sec.fields || []).map((field: any, fIdx: number) => (
                      <div
                        key={fIdx}
                        className="bg-white border border-[#D5DBD7] rounded p-3 space-y-2"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                          <div>
                            <label className="block text-[11px] font-medium text-[#5D676E]">
                              Field key *
                            </label>
                            <input
                              type="text"
                              required
                              value={field.key}
                              onChange={(e) => updateField(sIdx, fIdx, { key: e.target.value })}
                              className="w-full border border-[#D5DBD7] rounded px-2 py-1 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-[#5D676E]">
                              Label *
                            </label>
                            <input
                              type="text"
                              required
                              value={field.label}
                              onChange={(e) => updateField(sIdx, fIdx, { label: e.target.value })}
                              className="w-full border border-[#D5DBD7] rounded px-2 py-1 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-[#5D676E]">
                              Field type
                            </label>
                            <select
                              value={field.field_type}
                              onChange={(e) =>
                                updateField(sIdx, fIdx, { field_type: e.target.value })
                              }
                              className="w-full border border-[#D5DBD7] rounded px-2 py-1 text-xs bg-white"
                            >
                              {FIELD_TYPES.map((ft) => (
                                <option key={ft} value={ft}>
                                  {ft}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="flex items-end justify-between gap-2">
                            <label className="inline-flex items-center gap-1.5 text-xs text-[#22272B] pb-1">
                              <input
                                type="checkbox"
                                checked={Boolean(field.is_required)}
                                onChange={(e) =>
                                  updateField(sIdx, fIdx, { is_required: e.target.checked })
                                }
                              />
                              Required
                            </label>
                            {(sec.fields || []).length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeField(sIdx, fIdx)}
                                className="text-xs text-[#B42318] hover:underline pb-1"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        </div>

                        {['select', 'multiselect', 'radio'].includes(field.field_type) && (
                          <div>
                            <label className="block text-[11px] text-[#5D676E]">
                              Options (comma-separated) *
                            </label>
                            <input
                              type="text"
                              value={
                                Array.isArray(field.options)
                                  ? field.options.join(', ')
                                  : field.options || ''
                              }
                              onChange={(e) =>
                                updateField(sIdx, fIdx, {
                                  options: e.target.value.split(',').map((s) => s.trim()),
                                })
                              }
                              placeholder="Option A, Option B, Option C"
                              className="w-full border border-[#D5DBD7] rounded px-2 py-1 text-xs"
                            />
                          </div>
                        )}

                        {/* Validation & Field Conditional Visibility */}
                        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 pt-1 border-t border-[#F4F6F3]">
                          <div>
                            <label className="block text-[11px] text-[#5D676E]">
                              Min / Min len
                            </label>
                            <input
                              type="number"
                              value={
                                ['number', 'decimal'].includes(field.field_type)
                                  ? field.validation?.min ?? ''
                                  : field.validation?.min_length ?? ''
                              }
                              onChange={(e) => {
                                const v = e.target.value;
                                const keyName = ['number', 'decimal'].includes(field.field_type)
                                  ? 'min'
                                  : 'min_length';
                                updateField(sIdx, fIdx, {
                                  validation: {
                                    ...(field.validation || {}),
                                    [keyName]: v === '' ? undefined : Number(v),
                                  },
                                });
                              }}
                              className="w-full border border-[#D5DBD7] rounded px-2 py-1 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-[#5D676E]">
                              Max / Max len
                            </label>
                            <input
                              type="number"
                              value={
                                ['number', 'decimal'].includes(field.field_type)
                                  ? field.validation?.max ?? ''
                                  : field.validation?.max_length ?? ''
                              }
                              onChange={(e) => {
                                const v = e.target.value;
                                const keyName = ['number', 'decimal'].includes(field.field_type)
                                  ? 'max'
                                  : 'max_length';
                                updateField(sIdx, fIdx, {
                                  validation: {
                                    ...(field.validation || {}),
                                    [keyName]: v === '' ? undefined : Number(v),
                                  },
                                });
                              }}
                              className="w-full border border-[#D5DBD7] rounded px-2 py-1 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-[#5D676E]">
                              Visible when field
                            </label>
                            <select
                              value={field.conditional_visibility?.depends_on || ''}
                              onChange={(e) => {
                                const dep = e.target.value;
                                updateField(sIdx, fIdx, {
                                  conditional_visibility: dep
                                    ? {
                                        depends_on: dep,
                                        operator:
                                          field.conditional_visibility?.operator || 'equals',
                                        value: field.conditional_visibility?.value ?? '',
                                      }
                                    : null,
                                });
                              }}
                              className="w-full border border-[#D5DBD7] rounded px-2 py-1 text-xs bg-white"
                            >
                              <option value="">Always visible</option>
                              {allFieldKeys
                                .filter((k) => k !== field.key)
                                .map((k) => (
                                  <option key={k} value={k}>
                                    {k}
                                  </option>
                                ))}
                            </select>
                          </div>
                          {field.conditional_visibility?.depends_on && (
                            <>
                              <div>
                                <label className="block text-[11px] text-[#5D676E]">
                                  Operator
                                </label>
                                <select
                                  value={field.conditional_visibility.operator || 'equals'}
                                  onChange={(e) =>
                                    updateField(sIdx, fIdx, {
                                      conditional_visibility: {
                                        ...field.conditional_visibility,
                                        operator: e.target.value,
                                      },
                                    })
                                  }
                                  className="w-full border border-[#D5DBD7] rounded px-2 py-1 text-xs bg-white"
                                >
                                  {VISIBILITY_OPERATORS.map((op) => (
                                    <option key={op} value={op}>
                                      {op}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-[11px] text-[#5D676E]">Value</label>
                                <input
                                  type="text"
                                  value={field.conditional_visibility.value ?? ''}
                                  onChange={(e) =>
                                    updateField(sIdx, fIdx, {
                                      conditional_visibility: {
                                        ...field.conditional_visibility,
                                        value: e.target.value,
                                      },
                                    })
                                  }
                                  className="w-full border border-[#D5DBD7] rounded px-2 py-1 text-xs"
                                />
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-[#D5DBD7] flex items-center justify-end gap-3">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Saving form...' : 'Save form'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
