'use client';

import React, { useState, useEffect } from 'react';
import { Button, Badge } from '@campus-erp/ui';

interface RubricBuilderPanelProps {
  rubric: any;
  performanceIndicators: any[];
  programs: any[];
  onSaveFull: (rubricId: string, payload: Record<string, any>) => Promise<void>;
  onSelectFromPi: (rubricId: string, piIds: string[]) => Promise<void>;
  onAddCustomCategory: (rubricId: string, title: string, scale: any[]) => Promise<void>;
  onAddLevelAndCategory: (rubricId: string, payload: Record<string, any>) => Promise<void>;
  onPrintFullRubric: (rubricId: string) => Promise<void>;
  onClose: () => void;
}

export function RubricBuilderPanel({
  rubric,
  performanceIndicators,
  programs,
  onSaveFull,
  onSelectFromPi,
  onAddCustomCategory,
  onAddLevelAndCategory,
  onPrintFullRubric,
  onClose,
}: RubricBuilderPanelProps) {
  const [code, setCode] = useState(rubric.code || '');
  const [title, setTitle] = useState(rubric.title || '');
  const [appliesTo, setAppliesTo] = useState<'project' | 'seminar' | 'internship' | 'assignment'>(
    rubric.applies_to || 'project'
  );
  const [levels, setLevels] = useState<Array<Record<string, any>>>([]);
  const [criteria, setCriteria] = useState<Array<Record<string, any>>>([]);
  const [saving, setSaving] = useState(false);

  // Quick Add Level & Category controls ("Add Rubric Level and Category")
  const [newLevelName, setNewLevelName] = useState('');
  const [newLevelScore, setNewLevelScore] = useState('5');
  const [newCustomCatTitle, setNewCustomCatTitle] = useState('');

  // Select from Performance Indicator picker state
  const [showPiPicker, setShowPiPicker] = useState(false);
  const [piProgFilter, setPiProgFilter] = useState('all');
  const [piSearch, setPiSearch] = useState('');
  const [selectedPiIds, setSelectedPiIds] = useState<string[]>([]);

  // Full content print preview toggle
  const [showFullPrintPreview, setShowFullPrintPreview] = useState(false);

  useEffect(() => {
    setCode(rubric.code || '');
    setTitle(rubric.title || '');
    setAppliesTo(rubric.applies_to || 'project');
    setLevels(
      Array.isArray(rubric.levels)
        ? rubric.levels.map((l: any, idx: number) => ({
            id: l.id,
            name: l.name,
            score: String(Math.round(Number(l.score))),
            seq: Number(l.seq || idx + 1),
          }))
        : []
    );
    setCriteria(
      Array.isArray(rubric.criteria)
        ? rubric.criteria.map((c: any) => ({
            id: c.id,
            pi_id: c.pi_id || null,
            pi_code: c.pi_code || null,
            pi_statement: c.pi_statement || null,
            po_code: c.po_code || null,
            category_type: c.pi_id ? 'performance_indicator' : 'custom',
            title: c.title,
            scale: Array.isArray(c.scale) ? c.scale.map((s: any) => ({ ...s })) : [],
          }))
        : []
    );
  }, [rubric]);

  const updateCellDescriptor = (critIdx: number, levelObj: any, descValue: string) => {
    setCriteria((prev) =>
      prev.map((c, idx) => {
        if (idx !== critIdx) return c;
        const scaleCopy = Array.isArray(c.scale) ? [...c.scale] : [];
        const foundIdx = scaleCopy.findIndex(
          (s: any) =>
            String(s.label || '').toLowerCase() === String(levelObj.name || '').toLowerCase() ||
            Number(s.seq) === Number(levelObj.seq)
        );
        const updatedCell = {
          seq: Number(levelObj.seq),
          score: Math.round(Number(levelObj.score)),
          label: levelObj.name,
          desc: descValue,
        };
        if (foundIdx >= 0) {
          scaleCopy[foundIdx] = updatedCell;
        } else {
          scaleCopy.push(updatedCell);
        }
        return { ...c, scale: scaleCopy };
      })
    );
  };

  const getCellDesc = (crit: any, levelObj: any): string => {
    const scaleArr = Array.isArray(crit.scale) ? crit.scale : [];
    const match = scaleArr.find(
      (s: any) =>
        String(s.label || '').toLowerCase() === String(levelObj.name || '').toLowerCase() ||
        Number(s.seq) === Number(levelObj.seq) ||
        Math.round(Number(s.score)) === Math.round(Number(levelObj.score))
    );
    return match?.desc ?? '';
  };

  const handleSaveAll = async () => {
    setSaving(true);
    try {
      await onSaveFull(rubric.id, {
        code,
        title,
        applies_to: appliesTo,
        levels: levels.map((l, idx) => ({
          id: l.id,
          name: l.name,
          score: Number(l.score),
          seq: idx + 1,
        })),
        criteria: criteria.map((c) => ({
          id: c.id,
          pi_id: c.pi_id,
          title: c.title,
          scale: levels.map((l, lIdx) => ({
            seq: lIdx + 1,
            score: Math.round(Number(l.score)),
            label: l.name,
            desc: getCellDesc(c, l),
          })),
        })),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleQuickAddCustomCategory = async () => {
    if (!newCustomCatTitle.trim()) return;
    const defaultScale = levels.map((l, idx) => ({
      seq: idx + 1,
      score: Math.round(Number(l.score)),
      label: l.name,
      desc: `${l.name} performance in ${newCustomCatTitle.trim()}`,
    }));
    await onAddCustomCategory(rubric.id, newCustomCatTitle.trim(), defaultScale);
    setNewCustomCatTitle('');
  };

  const handleQuickAddLevel = async () => {
    if (!newLevelName.trim()) return;
    await onAddLevelAndCategory(rubric.id, {
      level: {
        name: newLevelName.trim(),
        score: Number(newLevelScore || 1),
        seq: levels.length + 1,
      },
    });
    setNewLevelName('');
  };

  const filteredPis = performanceIndicators.filter((pi) => {
    if (piProgFilter !== 'all' && String(pi.program_id) !== piProgFilter) return false;
    if (piSearch.trim()) {
      const q = piSearch.trim().toLowerCase();
      return (
        String(pi.code || '').toLowerCase().includes(q) ||
        String(pi.statement || '').toLowerCase().includes(q) ||
        String(pi.po_code || '').toLowerCase().includes(q) ||
        String(pi.competency_code || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="bg-white border border-[#D5DBD7] rounded-lg p-5 mb-6 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-4 border-b border-[#D5DBD7]">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <Badge variant="info">{rubric.code}</Badge>
            <Badge variant="neutral">Applies to: {appliesTo}</Badge>
            <Badge variant="success">{levels.length} levels</Badge>
            <Badge variant="attention">{criteria.length} categories / criteria</Badge>
          </div>
          <h2 className="text-lg font-bold text-[#22272B] break-words whitespace-pre-wrap">
            Rubric builder — {title || rubric.title}
          </h2>
          <p className="text-xs text-[#5D676E] mt-0.5">
            Configure rubric levels, custom categories, performance-indicator linked criteria, and print full untruncated rubric matrices.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShowFullPrintPreview((v) => !v)}
          >
            {showFullPrintPreview ? 'Back to editor' : 'Preview full print output'}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onPrintFullRubric(rubric.id)}
          >
            Print full rubric PDF
          </Button>
          <Button variant="primary" size="sm" onClick={handleSaveAll} loading={saving}>
            Update rubric
          </Button>
          <Button variant="quiet" size="sm" onClick={onClose}>
            Close builder
          </Button>
        </div>
      </div>

      {/* Rubric Metadata Form with 500-character limit counter */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-4">
        <div>
          <label htmlFor="builder-rubric-code" className="block text-xs font-semibold text-[#22272B] mb-1">
            Rubric code
          </label>
          <input
            id="builder-rubric-code"
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
          />
        </div>
        <div>
          <label htmlFor="builder-rubric-applies" className="block text-xs font-semibold text-[#22272B] mb-1">
            Applies to
          </label>
          <select
            id="builder-rubric-applies"
            value={appliesTo}
            onChange={(e) => setAppliesTo(e.target.value as any)}
            className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
          >
            <option value="project">Project</option>
            <option value="seminar">Seminar</option>
            <option value="internship">Internship</option>
            <option value="assignment">Assignment</option>
          </select>
        </div>
        <div className="md:col-span-2">
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="builder-rubric-title" className="block text-xs font-semibold text-[#22272B]">
              Rubric title (up to 500 characters)
            </label>
            <span
              data-testid="builder-title-char-count"
              className={`text-xs font-medium ${
                title.length > 500 ? 'text-[#B42318]' : 'text-[#5D676E]'
              }`}
            >
              {title.length} / 500 characters
            </span>
          </div>
          <textarea
            id="builder-rubric-title"
            rows={2}
            maxLength={500}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-[#D5DBD7] rounded focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
          />
        </div>
      </div>

      {/* Action Toolbar: Add Level, Add Custom Category, Select from Performance Indicator */}
      <div className="mt-4 p-3 rounded bg-[#F4F6F3] border border-[#D5DBD7] grid grid-cols-1 lg:grid-cols-3 gap-3">
        {/* Add Rubric Level */}
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-[#22272B]">Add rubric level</span>
          <div className="flex items-center gap-2">
            <input
              type="text"
              aria-label="New rubric level name"
              placeholder="Level name (e.g. Distinguished)"
              value={newLevelName}
              onChange={(e) => setNewLevelName(e.target.value)}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
            />
            <input
              type="number"
              aria-label="New rubric level score"
              min={0}
              max={100}
              value={newLevelScore}
              onChange={(e) => setNewLevelScore(e.target.value)}
              className="w-16 px-2 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
            />
            <Button variant="secondary" size="sm" onClick={handleQuickAddLevel}>
              Add level
            </Button>
          </div>
        </div>

        {/* Add Custom Category */}
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-[#22272B]">Add custom category</span>
          <div className="flex items-center gap-2">
            <input
              type="text"
              aria-label="Custom category title"
              placeholder="Custom category title (e.g. Oral defence & teamwork)"
              value={newCustomCatTitle}
              onChange={(e) => setNewCustomCatTitle(e.target.value)}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
            />
            <Button variant="secondary" size="sm" onClick={handleQuickAddCustomCategory}>
              Add custom category
            </Button>
          </div>
        </div>

        {/* Select from Performance Indicator */}
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-[#22272B]">Link OBE performance indicator</span>
          <div className="flex items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={() => setShowPiPicker((v) => !v)}
            >
              {showPiPicker ? 'Hide performance indicators' : 'Select from performance indicator'}
            </Button>
          </div>
        </div>
      </div>

      {/* Performance Indicator Picker Drawer */}
      {showPiPicker && (
        <div
          data-testid="pi-picker-panel"
          className="mt-4 p-4 rounded-lg border border-[#C3D4E7] bg-[#E6ECF3]/50"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-bold text-[#1E3A5F]">
                Select from performance indicator ({performanceIndicators.length} available)
              </h3>
              <p className="text-xs text-[#5D676E]">
                Choose one or more programme performance indicators (PO / Competency / PI) to add as rubric criteria.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter performance indicators by program"
                value={piProgFilter}
                onChange={(e) => setPiProgFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white"
              >
                <option value="all">All programmes</option>
                {programs.map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                aria-label="Search performance indicators"
                placeholder="Search PI code or statement..."
                value={piSearch}
                onChange={(e) => setPiSearch(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white"
              />
              <Button
                variant="primary"
                size="sm"
                disabled={selectedPiIds.length === 0}
                onClick={async () => {
                  await onSelectFromPi(rubric.id, selectedPiIds);
                  setSelectedPiIds([]);
                  setShowPiPicker(false);
                }}
              >
                Add selected PIs ({selectedPiIds.length})
              </Button>
            </div>
          </div>

          {filteredPis.length === 0 ? (
            <p className="text-xs text-[#5D676E] py-3">
              No performance indicators match the current filter. Create performance indicators in Outcome-based education or use Add custom category.
            </p>
          ) : (
            <div className="max-h-52 overflow-y-auto bg-white border border-[#D5DBD7] rounded divide-y divide-[#D5DBD7]">
              {filteredPis.map((pi: any) => {
                const checked = selectedPiIds.includes(String(pi.id));
                return (
                  <label
                    key={pi.id}
                    className="flex items-start gap-3 p-2.5 hover:bg-[#F4F6F3] cursor-pointer text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedPiIds((prev) => [...prev, String(pi.id)]);
                        } else {
                          setSelectedPiIds((prev) => prev.filter((id) => id !== String(pi.id)));
                        }
                      }}
                      className="mt-0.5 rounded border-[#D5DBD7] text-[#1E3A5F] focus:ring-[#1E3A5F]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[#22272B]">
                        <Badge variant="info">{pi.program_code}</Badge>
                        <Badge variant="success">{pi.po_code}</Badge>
                        {pi.competency_code && <Badge variant="neutral">{pi.competency_code}</Badge>}
                        <span>PI {pi.code}</span>
                      </div>
                      <p className="text-[#5D676E] mt-0.5 break-words">{pi.statement}</p>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Full Content Print Output View OR Editable Matrix Grid */}
      {showFullPrintPreview ? (
        <div
          data-testid="full-content-print-preview"
          className="mt-5 p-4 border-2 border-[#23362F] rounded-lg bg-white"
        >
          <div className="border-b border-[#23362F] pb-3 mb-3">
            <p className="text-xs uppercase font-semibold text-[#1F7A4D]">
              Full content print output (zero truncation)
            </p>
            <h3 className="text-base font-bold text-[#22272B] whitespace-pre-wrap break-words">
              {code} — {title}
            </h3>
            <p className="text-xs text-[#5D676E] mt-1">
              Applies to: {appliesTo} | Levels: {levels.length} | Categories / Criteria: {criteria.length}
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-[#F4F6F3]">
                  <th className="border border-[#23362F] p-2.5 text-left font-bold text-[#22272B] w-1/4">
                    Category / Criterion &amp; Performance Indicator
                  </th>
                  {levels.map((lvl, idx) => (
                    <th
                      key={idx}
                      className="border border-[#23362F] p-2.5 text-left font-bold text-[#22272B]"
                    >
                      {lvl.name} ({lvl.score} pts)
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {criteria.map((c, idx) => (
                  <tr key={c.id || idx}>
                    <td className="border border-[#D5DBD7] p-2.5 align-top whitespace-pre-wrap break-words">
                      <div className="font-semibold text-[#22272B]">
                        {idx + 1}. {c.title}
                      </div>
                      {c.pi_id ? (
                        <div className="mt-1 text-[11px] text-[#1E3A5F]">
                          PI {c.pi_code} ({c.po_code || 'PO'}): {c.pi_statement}
                        </div>
                      ) : (
                        <div className="mt-1 text-[11px] text-[#5D676E]">Custom category</div>
                      )}
                    </td>
                    {levels.map((lvl, lIdx) => (
                      <td
                        key={lIdx}
                        className="border border-[#D5DBD7] p-2.5 align-top whitespace-pre-wrap break-words text-[#22272B]"
                      >
                        {getCellDesc(c, lvl)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="mt-5 overflow-x-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="bg-[#F4F6F3] border-b border-[#D5DBD7]">
                <th className="p-3 text-left font-semibold text-[#22272B] min-w-[240px] border border-[#D5DBD7]">
                  Category / Criterion ({criteria.length})
                </th>
                {levels.map((lvl, lIdx) => (
                  <th key={lvl.id || lIdx} className="p-2.5 text-left min-w-[200px] border border-[#D5DBD7]">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        aria-label={`Level ${lIdx + 1} name`}
                        value={lvl.name}
                        onChange={(e) =>
                          setLevels((prev) =>
                            prev.map((x, i) => (i === lIdx ? { ...x, name: e.target.value } : x))
                          )
                        }
                        className="w-full px-2 py-1 text-xs font-semibold border border-[#D5DBD7] rounded bg-white"
                      />
                      <input
                        type="number"
                        aria-label={`Level ${lIdx + 1} score`}
                        value={lvl.score}
                        onChange={(e) =>
                          setLevels((prev) =>
                            prev.map((x, i) => (i === lIdx ? { ...x, score: e.target.value } : x))
                          )
                        }
                        className="w-14 px-1.5 py-1 text-xs font-semibold border border-[#D5DBD7] rounded bg-white"
                      />
                      {levels.length > 1 && (
                        <button
                          type="button"
                          title="Remove level"
                          onClick={() => setLevels((prev) => prev.filter((_, i) => i !== lIdx))}
                          className="text-xs text-[#B42318] hover:bg-[#FCE9E7] px-1.5 py-1 rounded"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {criteria.length === 0 ? (
                <tr>
                  <td
                    colSpan={Math.max(2, levels.length + 1)}
                    className="p-6 text-center text-sm text-[#5D676E] border border-[#D5DBD7]"
                  >
                    No criteria added yet. Use &ldquo;Add custom category&rdquo; or &ldquo;Select from performance indicator&rdquo; above to add evaluation criteria.
                  </td>
                </tr>
              ) : (
                criteria.map((crit, cIdx) => (
                  <tr key={crit.id || cIdx} className="border-b border-[#D5DBD7]">
                    <td className="p-3 align-top border border-[#D5DBD7] bg-[#F4F6F3]/40">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        {crit.pi_id ? (
                          <Badge variant="info">
                            {crit.po_code ? `${crit.po_code} · ` : ''}PI {crit.pi_code || crit.pi_id}
                          </Badge>
                        ) : (
                          <Badge variant="neutral">Custom category</Badge>
                        )}
                        <button
                          type="button"
                          onClick={() => setCriteria((prev) => prev.filter((_, i) => i !== cIdx))}
                          className="text-xs text-[#B42318] hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                      <textarea
                        rows={3}
                        aria-label={`Criterion ${cIdx + 1} title`}
                        value={crit.title}
                        onChange={(e) =>
                          setCriteria((prev) =>
                            prev.map((x, i) => (i === cIdx ? { ...x, title: e.target.value } : x))
                          )
                        }
                        className="w-full px-2 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
                      />
                    </td>
                    {levels.map((lvl, lIdx) => (
                      <td key={lIdx} className="p-2.5 align-top border border-[#D5DBD7]">
                        <textarea
                          rows={4}
                          aria-label={`Descriptor for criterion ${cIdx + 1} level ${lvl.name}`}
                          value={getCellDesc(crit, lvl)}
                          onChange={(e) => updateCellDescriptor(cIdx, lvl, e.target.value)}
                          placeholder={`Describe ${lvl.name} (${lvl.score} pts)...`}
                          className="w-full px-2 py-1.5 text-xs border border-[#D5DBD7] rounded bg-white focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
                        />
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
